"""Gmail API (OAuth 2.0 HTTPS) booking confirmation email service and queue."""
from __future__ import annotations

import asyncio
import base64
import html
import logging
import os
import re
import threading
import time
from collections.abc import Callable, Sequence
from contextlib import suppress
from dataclasses import dataclass
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import parseaddr

import httpx
from sqlalchemy import inspect, select, update
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import (
    Booking,
    BookingEmailJob,
    Bus,
    Operator,
    Route,
    Seat,
    Stop,
    Trip,
    utc_now_naive,
)
from app.pdf_ticket import render_booking_ticket_pdf, safe_ticket_filename

logger = logging.getLogger(__name__)

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
DEFAULT_HTTP_TIMEOUT_SECONDS = 20.0
TOKEN_EXPIRY_SKEW_SECONDS = 60.0

MAX_EMAIL_ATTEMPTS = 5
LOCK_LEASE_SECONDS = 300
POLL_INTERVAL_SECONDS = 10.0
RETRY_BACKOFF_SECONDS = (30, 120, 300, 900)
MIGRATION_PATH = "migrations/20261220_add_ticket_email_job_columns.sql"
EMAIL_PATTERN = re.compile(r"^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$")
REQUIRED_JOB_COLUMNS = frozenset({"locked_at", "last_error"})


class EmailError(Exception):
    """Base error for email configuration and delivery failures."""


class EmailPermanentError(EmailError):
    """Non-retryable error (bad config, bad recipient, auth or 4xx rejection)."""


class EmailConfigurationError(EmailPermanentError):
    """Gmail API environment variables are missing or invalid."""


class InvalidRecipientError(EmailPermanentError):
    """Recipient or sender email address failed validation."""


class EmailAuthenticationError(EmailPermanentError):
    """Google OAuth 2.0 token refresh or Gmail authorization failed."""


class EmailTransientError(EmailError):
    """Temporary Gmail API or network error eligible for retry."""


@dataclass(frozen=True)
class GmailAPIConfig:
    client_id: str
    client_secret: str
    refresh_token: str
    sender_email: str
    timeout: float = DEFAULT_HTTP_TIMEOUT_SECONDS


@dataclass(frozen=True)
class EmailAttachment:
    """Binary attachment added to the multipart MIME message."""

    filename: str
    content: bytes
    maintype: str
    subtype: str


@dataclass(frozen=True)
class PassengerEmailDetail:
    name: str
    seat_number: str
    age: int | None
    gender: str | None
    phone: str | None = None


@dataclass(frozen=True)
class BookingEmailSnapshot:
    pnr: str
    customer_name: str
    primary_email: str
    operator_name: str
    origin: str
    destination: str
    travel_date: str
    departure_time: str | None
    boarding_point: str
    dropping_point: str
    seat_numbers: tuple[str, ...]
    passengers: tuple[PassengerEmailDetail, ...]
    total_fare_inr: int | None
    bus_type: str | None = None
    bus_registration: str | None = None
    arrival_time: str | None = None


_token_lock = threading.Lock()
_cached_access_token: str | None = None
_cached_token_key: tuple[str, str] | None = None
_cached_token_expires_at: float = 0.0


def clear_access_token_cache() -> None:
    """Clear the cached Gmail OAuth access token."""
    global _cached_access_token, _cached_token_key, _cached_token_expires_at
    with _token_lock:
        _cached_access_token = None
        _cached_token_key = None
        _cached_token_expires_at = 0.0


def validate_email_address(address: str, field_name: str = "recipient") -> str:
    """Validate an email address and reject CR/LF header injection."""
    if not isinstance(address, str):
        raise InvalidRecipientError(f"Invalid {field_name} email address")
    if "\r" in address or "\n" in address:
        raise InvalidRecipientError(f"Invalid {field_name} email address")
    cleaned = address.strip()
    if not cleaned or len(cleaned) > 254:
        raise InvalidRecipientError(f"Invalid {field_name} email address")
    _display, parsed = parseaddr(cleaned)
    if parsed != cleaned or not EMAIL_PATTERN.fullmatch(parsed):
        raise InvalidRecipientError(f"Invalid {field_name} email address")
    return parsed


def load_gmail_api_config() -> GmailAPIConfig:
    """Load and validate Gmail API OAuth 2.0 configuration from env vars."""
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    refresh_token = os.getenv("GOOGLE_REFRESH_TOKEN", "").strip()
    sender_email = os.getenv("GOOGLE_SENDER_EMAIL", "").strip()

    missing = [
        name
        for name, value in (
            ("GOOGLE_CLIENT_ID", client_id),
            ("GOOGLE_CLIENT_SECRET", client_secret),
            ("GOOGLE_REFRESH_TOKEN", refresh_token),
            ("GOOGLE_SENDER_EMAIL", sender_email),
        )
        if not value
    ]
    if missing:
        raise EmailConfigurationError(
            f"Missing Gmail API environment variables: {', '.join(missing)}"
        )
    try:
        validated_sender = validate_email_address(sender_email, field_name="sender")
    except InvalidRecipientError as exc:
        raise EmailConfigurationError(
            "GOOGLE_SENDER_EMAIL is not a valid email"
        ) from exc

    return GmailAPIConfig(
        client_id=client_id,
        client_secret=client_secret,
        refresh_token=refresh_token,
        sender_email=validated_sender,
    )


def is_gmail_api_configured() -> bool:
    """Return True when all required Gmail API env vars are present and valid."""
    try:
        load_gmail_api_config()
    except EmailConfigurationError:
        return False
    return True


is_email_configured = is_gmail_api_configured


def _format_time_ist(value: datetime | None) -> str | None:
    if value is None:
        return None
    hour_24 = value.hour
    suffix = "AM" if hour_24 < 12 else "PM"
    hour_12 = hour_24 % 12 or 12
    return f"{hour_12}:{value.minute:02d} {suffix} IST"


def _format_inr(amount: int) -> str:
    return f"INR {amount:,}"


def _message_id_for_pnr(pnr: str, from_email: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9_-]", "", pnr).lower() or "booking"
    domain = from_email.split("@", 1)[1].lower()
    return f"<auvora-booking-{slug}@{domain}>"


def _sanitize_error(error: Exception) -> str:
    if isinstance(error, EmailError):
        return str(error)[:255]
    return type(error).__name__[:255]


def _render_plain_text(snapshot: BookingEmailSnapshot) -> str:
    lines = [
        "AUVORA — Booking Confirmed",
        "",
        f"Hello {snapshot.customer_name},",
        "",
        "Your bus reservation is confirmed. Your PDF e-ticket is attached.",
        "",
        f"Booking PNR: {snapshot.pnr}",
        f"Route: {snapshot.origin} to {snapshot.destination}",
        f"Travel Date: {snapshot.travel_date}",
    ]
    if snapshot.departure_time:
        lines.append(f"Departure Time: {snapshot.departure_time}")
    if snapshot.arrival_time:
        lines.append(f"Arrival Time: {snapshot.arrival_time}")
    lines.extend(
        [
            f"Bus Operator: {snapshot.operator_name}",
            f"Boarding Point: {snapshot.boarding_point}",
            f"Dropping Point: {snapshot.dropping_point}",
            f"Seat Numbers: {', '.join(snapshot.seat_numbers)}",
        ]
    )
    if snapshot.total_fare_inr is not None:
        lines.append(f"Booking Amount: {_format_inr(snapshot.total_fare_inr)}")
    lines.append("")
    lines.append("Passengers:")
    for passenger in snapshot.passengers:
        extras = []
        if passenger.age is not None:
            extras.append(f"Age {passenger.age}")
        if passenger.gender:
            extras.append(passenger.gender)
        suffix = f" ({', '.join(extras)})" if extras else ""
        lines.append(f"- {passenger.name} | Seat {passenger.seat_number}{suffix}")
    lines.extend(
        [
            "",
            "Keep this booking reference handy for boarding or cancellation.",
            "— AUVORA",
        ]
    )
    return "\n".join(lines)


def _render_html(snapshot: BookingEmailSnapshot) -> str:
    esc = html.escape
    passenger_rows = []
    for passenger in snapshot.passengers:
        meta_parts = []
        if passenger.age is not None:
            meta_parts.append(f"Age {esc(str(passenger.age))}")
        if passenger.gender:
            meta_parts.append(esc(passenger.gender))
        meta = f" &middot; {' &middot; '.join(meta_parts)}" if meta_parts else ""
        passenger_rows.append(
            "<tr>"
            '<td style="padding:10px 12px;border-bottom:1px solid #ead8cb;'
            'color:#351426;font-size:14px;line-height:1.4;">'
            f"<strong>{esc(passenger.name)}</strong>"
            f'<span style="color:#6d4756;font-size:13px;">{meta}</span>'
            "</td>"
            '<td align="right" style="padding:10px 12px;'
            'border-bottom:1px solid #ead8cb;color:#351426;font-size:14px;'
            'font-weight:700;white-space:nowrap;">'
            f"Seat {esc(passenger.seat_number)}"
            "</td>"
            "</tr>"
        )
    departure_row = ""
    if snapshot.departure_time:
        departure_row = (
            '<tr><td style="padding:8px 0;color:#6d4756;font-size:13px;">'
            "Departure Time</td>"
            '<td align="right" style="padding:8px 0;color:#351426;'
            'font-size:14px;font-weight:600;">'
            f"{esc(snapshot.departure_time)}</td></tr>"
        )
    arrival_row = ""
    if snapshot.arrival_time:
        arrival_row = (
            '<tr><td style="padding:8px 0;color:#6d4756;font-size:13px;">'
            "Arrival Time</td>"
            '<td align="right" style="padding:8px 0;color:#351426;'
            'font-size:14px;font-weight:600;">'
            f"{esc(snapshot.arrival_time)}</td></tr>"
        )
    amount_row = ""
    if snapshot.total_fare_inr is not None:
        amount_row = (
            '<tr><td style="padding:12px 0 0;border-top:1px solid #ead8cb;'
            'color:#6d4756;font-size:13px;font-weight:600;">Booking Amount</td>'
            '<td align="right" style="padding:12px 0 0;'
            'border-top:1px solid #ead8cb;color:#351426;font-size:18px;'
            f'font-weight:800;">{esc(_format_inr(snapshot.total_fare_inr))}</td></tr>'
        )
    operator_meta = esc(snapshot.operator_name)
    if snapshot.bus_type:
        operator_meta = f"{operator_meta} &middot; {esc(snapshot.bus_type)}"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>AUVORA Booking Confirmation</title>
</head>
<body style="margin:0;padding:0;background-color:#FFF5ED;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#351426;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF5ED;">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #ead8cb;border-radius:16px;overflow:hidden;">
<tr>
<td style="background-color:#351426;padding:28px 28px 24px;">
<p style="margin:0;color:#E9B18C;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;">AUVORA</p>
<h1 style="margin:8px 0 0;color:#FFF5ED;font-size:24px;line-height:1.25;font-weight:800;">Booking Confirmed</h1>
<p style="margin:10px 0 0;color:#f3dfd2;font-size:14px;line-height:1.5;">Hello {esc(snapshot.customer_name)}, your reservation is confirmed and your PDF e-ticket is attached.</p>
</td>
</tr>
<tr>
<td style="background-color:#98536A;padding:12px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td style="color:#FFF5ED;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">Booking PNR</td>
<td align="right" style="color:#FFF5ED;font-size:16px;font-weight:800;letter-spacing:0.06em;">{esc(snapshot.pnr)}</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:24px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF5ED;border:1px solid #ead8cb;border-radius:12px;">
<tr>
<td style="padding:18px 20px;">
<p style="margin:0;color:#98536A;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">Journey Route</p>
<p style="margin:6px 0 0;color:#351426;font-size:20px;font-weight:800;line-height:1.3;">{esc(snapshot.origin)} &#8594; {esc(snapshot.destination)}</p>
<p style="margin:6px 0 0;color:#6d4756;font-size:13px;">{operator_meta}</p>
</td>
</tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;">
<tr>
<td style="padding:8px 0;color:#6d4756;font-size:13px;">Travel Date</td>
<td align="right" style="padding:8px 0;color:#351426;font-size:14px;font-weight:600;">{esc(snapshot.travel_date)}</td>
</tr>
{departure_row}
{arrival_row}
<tr>
<td style="padding:8px 0;color:#6d4756;font-size:13px;">Boarding Point</td>
<td align="right" style="padding:8px 0;color:#351426;font-size:14px;font-weight:600;">{esc(snapshot.boarding_point)}</td>
</tr>
<tr>
<td style="padding:8px 0;color:#6d4756;font-size:13px;">Dropping Point</td>
<td align="right" style="padding:8px 0;color:#351426;font-size:14px;font-weight:600;">{esc(snapshot.dropping_point)}</td>
</tr>
<tr>
<td style="padding:8px 0;color:#6d4756;font-size:13px;">Seat Numbers</td>
<td align="right" style="padding:8px 0;color:#351426;font-size:14px;font-weight:700;">{esc(', '.join(snapshot.seat_numbers))}</td>
</tr>
{amount_row}
</table>
<p style="margin:24px 0 8px;color:#98536A;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">Passenger Details</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #ead8cb;">
{''.join(passenger_rows)}
</table>
<p style="margin:22px 0 0;color:#6d4756;font-size:12px;line-height:1.6;">Please keep the attached PDF e-ticket and your PNR handy when boarding or managing your reservation.</p>
</td>
</tr>
<tr>
<td style="background-color:#351426;padding:16px 28px;text-align:center;">
<p style="margin:0;color:#E9B18C;font-size:12px;font-weight:600;">AUVORA &middot; Your journey, your way.</p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>"""


def build_booking_confirmation_message(
    snapshot: BookingEmailSnapshot,
    recipient_email: str,
    from_email: str,
    attachments: Sequence[EmailAttachment] | None = None,
) -> EmailMessage:
    """Build a multipart plain-text + HTML confirmation email message."""
    validated_to = validate_email_address(recipient_email, field_name="recipient")
    validated_from = validate_email_address(from_email, field_name="sender")

    message = EmailMessage()
    message["Subject"] = (
        f"AUVORA Booking Confirmed — {snapshot.pnr} "
        f"({snapshot.origin} to {snapshot.destination})"
    )
    message["From"] = f"AUVORA <{validated_from}>"
    message["To"] = validated_to
    message["Message-ID"] = _message_id_for_pnr(snapshot.pnr, validated_from)

    message.set_content(_render_plain_text(snapshot))
    message.add_alternative(_render_html(snapshot), subtype="html")

    for attachment in attachments or ():
        message.add_attachment(
            attachment.content,
            maintype=attachment.maintype,
            subtype=attachment.subtype,
            filename=attachment.filename,
        )
    return message


def _extract_oauth_error_code(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return ""
    if isinstance(payload, dict):
        error = payload.get("error")
        if isinstance(error, str):
            return error[:60]
    return ""


def fetch_google_access_token(
    config: GmailAPIConfig,
    *,
    force_refresh: bool = False,
) -> str:
    """Exchange OAuth 2.0 refresh token for a short-lived Gmail access token."""
    global _cached_access_token, _cached_token_key, _cached_token_expires_at
    key = (config.client_id, config.refresh_token)
    now = time.monotonic()

    if not force_refresh:
        with _token_lock:
            if (
                _cached_access_token
                and _cached_token_key == key
                and now < _cached_token_expires_at
            ):
                return _cached_access_token

    try:
        response = httpx.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": config.client_id,
                "client_secret": config.client_secret,
                "refresh_token": config.refresh_token,
                "grant_type": "refresh_token",
            },
            timeout=config.timeout,
        )
    except httpx.TimeoutException as exc:
        raise EmailTransientError("Google OAuth token request timed out") from exc
    except httpx.HTTPError as exc:
        raise EmailTransientError("Google OAuth token request failed") from exc

    if response.status_code in {400, 401, 403}:
        code = _extract_oauth_error_code(response)
        label = f" ({code})" if code else ""
        logger.error("Google OAuth token refresh rejected: HTTP %s%s", response.status_code, label)
        raise EmailAuthenticationError(f"Gmail OAuth token refresh failed{label}")
    if response.status_code == 429 or response.status_code >= 500:
        raise EmailTransientError(
            f"Temporary Google OAuth error (HTTP {response.status_code})"
        )
    if response.status_code >= 400:
        raise EmailPermanentError(
            f"Google OAuth error (HTTP {response.status_code})"
        )

    try:
        payload = response.json()
        access_token = payload.get("access_token")
        expires_in = float(payload.get("expires_in", 3600))
    except (ValueError, TypeError) as exc:
        raise EmailPermanentError("Invalid Google OAuth token response") from exc
    if not isinstance(access_token, str) or not access_token:
        raise EmailPermanentError("Google OAuth response missing access_token")

    ttl = max(0.0, expires_in - TOKEN_EXPIRY_SKEW_SECONDS)
    with _token_lock:
        _cached_access_token = access_token
        _cached_token_key = key
        _cached_token_expires_at = time.monotonic() + ttl
    return access_token


def _post_gmail_message(
    raw_b64: str,
    access_token: str,
    timeout: float,
) -> httpx.Response:
    return httpx.post(
        GMAIL_SEND_URL,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        },
        json={"raw": raw_b64},
        timeout=timeout,
    )


def send_email_via_gmail_api(
    message: EmailMessage,
    config: GmailAPIConfig | None = None,
) -> None:
    """Send a MIME EmailMessage over HTTPS using Google's Gmail API."""
    gmail_config = config or load_gmail_api_config()
    raw_b64 = base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")

    access_token = fetch_google_access_token(gmail_config)
    try:
        response = _post_gmail_message(raw_b64, access_token, gmail_config.timeout)
        if response.status_code == 401:
            # Token may have been revoked early; refresh once and retry.
            clear_access_token_cache()
            access_token = fetch_google_access_token(gmail_config, force_refresh=True)
            response = _post_gmail_message(raw_b64, access_token, gmail_config.timeout)
    except httpx.TimeoutException as exc:
        raise EmailTransientError("Gmail API send timed out") from exc
    except httpx.HTTPError as exc:
        raise EmailTransientError("Gmail API connection failed") from exc

    if 200 <= response.status_code < 300:
        return
    if response.status_code in {401, 403}:
        logger.error("Gmail API authorization failed: HTTP %s", response.status_code)
        raise EmailAuthenticationError(
            f"Gmail API authorization failed (HTTP {response.status_code})"
        )
    if response.status_code == 429 or response.status_code >= 500:
        raise EmailTransientError(
            f"Temporary Gmail API error (HTTP {response.status_code})"
        )
    raise EmailPermanentError(
        f"Gmail API rejected message (HTTP {response.status_code})"
    )


def email_job_schema_ready(session: Session) -> bool:
    """Verify ticket_email_jobs exists and includes required additive columns."""
    bind = session.get_bind()
    inspector = inspect(bind)
    if "ticket_email_jobs" not in inspector.get_table_names():
        return False
    columns = {col["name"] for col in inspector.get_columns("ticket_email_jobs")}
    return REQUIRED_JOB_COLUMNS.issubset(columns)


def enqueue_booking_email_job(
    pnr: str,
    recipient_email: str,
    session_factory: Callable[[], Session] = SessionLocal,
) -> bool:
    """Persist one email job in its own transaction, never affecting the booking."""
    try:
        validated_recipient = validate_email_address(
            recipient_email, field_name="recipient"
        )
    except InvalidRecipientError:
        logger.warning("Skipping email job for PNR %s: invalid recipient email", pnr)
        return False

    try:
        with session_factory() as db:
            if not email_job_schema_ready(db):
                logger.warning(
                    "Skipping email job enqueue for PNR %s: apply %s first",
                    pnr,
                    MIGRATION_PATH,
                )
                return False
            existing = db.scalar(
                select(BookingEmailJob.id).where(BookingEmailJob.pnr == pnr)
            )
            if existing is not None:
                return False
            db.add(
                BookingEmailJob(
                    pnr=pnr,
                    recipient_email=validated_recipient,
                    attempts=0,
                    next_attempt_at=utc_now_naive(),
                )
            )
            db.commit()
            return True
    except IntegrityError:
        return False
    except (OperationalError, ProgrammingError):
        logger.warning(
            "Unable to enqueue confirmation email for PNR %s (database error)", pnr
        )
        return False
    except Exception:
        logger.exception("Unexpected error enqueueing email job for PNR %s", pnr)
        return False


def build_booking_snapshot(db: Session, pnr: str) -> BookingEmailSnapshot | None:
    """Load real confirmed booking data for the confirmation email and PDF."""
    rows = db.scalars(
        select(Booking).where(Booking.pnr == pnr).order_by(Booking.id)
    ).all()
    if not rows or any(row.status != "CONFIRMED" for row in rows):
        return None
    primary = rows[0]
    trip = db.get(Trip, primary.trip_id)
    route = db.get(Route, trip.route_id) if trip else None
    boarding = db.get(Stop, primary.boarding_stop_id)
    dropping = db.get(Stop, primary.drop_stop_id)
    if not trip or not route or not boarding or not dropping:
        return None

    seat_ids = [row.seat_id for row in rows]
    seat_names = dict(
        db.execute(select(Seat.id, Seat.seat_number).where(Seat.id.in_(seat_ids))).all()
    )
    if len(seat_names) != len(set(seat_ids)):
        return None

    bus = db.get(Bus, trip.bus_id) if trip.bus_id else None
    operator = db.get(Operator, bus.operator_id) if bus else None
    operator_name = operator.name if operator else trip.bus_name
    total_fare = (
        trip.fare_inr * len(seat_ids) if trip.fare_inr and trip.fare_inr > 0 else None
    )

    passengers = tuple(
        PassengerEmailDetail(
            name=row.passenger_name,
            seat_number=seat_names[row.seat_id],
            age=row.passenger_age,
            gender=row.passenger_gender,
            phone=row.passenger_phone or None,
        )
        for row in rows
    )
    return BookingEmailSnapshot(
        pnr=primary.pnr,
        customer_name=primary.passenger_name,
        primary_email=primary.passenger_email,
        operator_name=operator_name,
        origin=route.origin,
        destination=route.destination,
        travel_date=trip.travel_date.strftime("%d %b %Y"),
        departure_time=_format_time_ist(trip.departure_at),
        arrival_time=_format_time_ist(trip.arrival_at),
        boarding_point=boarding.name,
        dropping_point=dropping.name,
        seat_numbers=tuple(seat_names[row.seat_id] for row in rows),
        passengers=passengers,
        total_fare_inr=total_fare,
        bus_type=trip.bus_type or None,
        bus_registration=bus.registration if bus else None,
    )


def claim_next_email_job(db: Session) -> BookingEmailJob | None:
    """Atomically claim one due email job without holding locks across HTTPS I/O."""
    now = utc_now_naive()
    stale_cutoff = now - timedelta(seconds=LOCK_LEASE_SECONDS)
    dialect = db.get_bind().dialect.name

    due_filter = (
        BookingEmailJob.sent_at.is_(None),
        BookingEmailJob.failed_at.is_(None),
        BookingEmailJob.next_attempt_at <= now,
        BookingEmailJob.locked_at.is_(None) | (BookingEmailJob.locked_at < stale_cutoff),
    )

    if dialect == "postgresql":
        job = db.scalar(
            select(BookingEmailJob)
            .where(*due_filter)
            .order_by(BookingEmailJob.next_attempt_at, BookingEmailJob.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if job is None:
            return None
        job.locked_at = now
        db.commit()
        db.refresh(job)
        return job

    # SQLite fallback: atomic conditional UPDATE with retry on contention.
    candidate_ids = db.scalars(
        select(BookingEmailJob.id)
        .where(*due_filter)
        .order_by(BookingEmailJob.next_attempt_at, BookingEmailJob.id)
        .limit(5)
    ).all()
    for job_id in candidate_ids:
        result = db.execute(
            update(BookingEmailJob)
            .where(BookingEmailJob.id == job_id, *due_filter)
            .values(locked_at=now)
        )
        if result.rowcount == 1:
            db.commit()
            return db.get(BookingEmailJob, job_id)
        db.rollback()
    return None


def _mark_job_sent(
    session_factory: Callable[[], Session],
    job_id: int,
) -> None:
    now = utc_now_naive()
    with session_factory() as db:
        job = db.get(BookingEmailJob, job_id)
        if job is None:
            return
        job.sent_at = now
        job.locked_at = None
        job.last_error = None
        db.commit()


def _mark_job_failed(
    session_factory: Callable[[], Session],
    job_id: int,
    reason: str,
    *,
    transient: bool,
) -> None:
    now = utc_now_naive()
    with session_factory() as db:
        job = db.get(BookingEmailJob, job_id)
        if job is None or job.sent_at is not None:
            return
        job.attempts += 1
        job.locked_at = None
        job.last_error = reason[:255]
        if not transient or job.attempts >= MAX_EMAIL_ATTEMPTS:
            job.failed_at = now
        else:
            delay_index = min(job.attempts - 1, len(RETRY_BACKOFF_SECONDS) - 1)
            job.next_attempt_at = now + timedelta(
                seconds=RETRY_BACKOFF_SECONDS[delay_index]
            )
        db.commit()


def process_next_email_job(
    session_factory: Callable[[], Session] = SessionLocal,
    config: GmailAPIConfig | None = None,
) -> bool:
    """Claim one pending job, render its PDF ticket, and send via Gmail API."""
    with session_factory() as db:
        if not email_job_schema_ready(db):
            logger.warning(
                "Email worker paused: apply %s to add missing columns.", MIGRATION_PATH
            )
            return False
        job = claim_next_email_job(db)
        if job is None:
            return False
        job_id = job.id
        pnr = job.pnr
        stored_recipient = job.recipient_email
        snapshot = build_booking_snapshot(db, pnr)

    if snapshot is None:
        _mark_job_failed(
            session_factory,
            job_id,
            "Booking missing or not confirmed",
            transient=False,
        )
        return True

    recipient = stored_recipient or snapshot.primary_email
    try:
        gmail_config = config or load_gmail_api_config()
        pdf_bytes = render_booking_ticket_pdf(snapshot)
        attachment = EmailAttachment(
            filename=safe_ticket_filename(snapshot.pnr),
            content=pdf_bytes,
            maintype="application",
            subtype="pdf",
        )
        message = build_booking_confirmation_message(
            snapshot=snapshot,
            recipient_email=recipient,
            from_email=gmail_config.sender_email,
            attachments=[attachment],
        )
        send_email_via_gmail_api(message, config=gmail_config)
    except EmailPermanentError as exc:
        logger.warning(
            "Permanent email failure for PNR %s: %s", pnr, _sanitize_error(exc)
        )
        _mark_job_failed(
            session_factory, job_id, _sanitize_error(exc), transient=False
        )
        return True
    except EmailTransientError as exc:
        logger.warning(
            "Transient email failure for PNR %s: %s", pnr, _sanitize_error(exc)
        )
        _mark_job_failed(
            session_factory, job_id, _sanitize_error(exc), transient=True
        )
        return True
    except Exception as exc:
        logger.exception("Unexpected email failure for PNR %s", pnr)
        _mark_job_failed(
            session_factory, job_id, _sanitize_error(exc), transient=True
        )
        return True

    _mark_job_sent(session_factory, job_id)
    logger.info("Sent PDF ticket email via Gmail API for PNR %s", pnr)
    return True


async def booking_email_worker(
    wake_event: asyncio.Event,
    session_factory: Callable[[], Session] = SessionLocal,
) -> None:
    """Background asyncio task delivering queued PDF ticket emails via Gmail API."""
    try:
        with session_factory() as db:
            ready = email_job_schema_ready(db)
    except (OperationalError, ProgrammingError):
        ready = False
    if not ready:
        logger.warning(
            "Confirmation email worker not started: apply %s first.",
            MIGRATION_PATH,
        )
        return

    logger.info("Booking PDF email worker started (Gmail API HTTPS transport)")
    while True:
        wake_event.clear()
        try:
            processed = await asyncio.to_thread(process_next_email_job, session_factory)
            if processed:
                continue
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Unhandled error in booking email worker loop")

        with suppress(TimeoutError):
            await asyncio.wait_for(wake_event.wait(), timeout=POLL_INTERVAL_SECONDS)
