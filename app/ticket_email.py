"""Background delivery of confirmed booking tickets through Resend."""
import asyncio
import base64
import logging
import os
from datetime import timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import (
    Booking,
    Bus,
    Operator,
    Route,
    Seat,
    Stop,
    TicketEmailJob,
    Trip,
    utc_now_naive,
)
from app.ticket_documents import (
    TicketPassenger,
    TicketSnapshot,
    confirmation_html,
    confirmation_subject,
    render_ticket_pdf,
)

logger = logging.getLogger(__name__)


def email_configured() -> bool:
    return bool(os.getenv("RESEND_API_KEY", "").strip()
                and os.getenv("TICKET_EMAIL_FROM", "").strip())


def ticket_snapshot(
    db: Session, booking: Booking, contact_email: str | None = None
) -> TicketSnapshot:
    rows = db.scalars(select(Booking).where(Booking.pnr == booking.pnr)
                      .order_by(Booking.id)).all()
    trip = db.get(Trip, booking.trip_id)
    if not trip:
        raise ValueError("Trip unavailable")
    route = db.get(Route, trip.route_id)
    if not route:
        raise ValueError("Route unavailable")
    bus = db.get(Bus, trip.bus_id) if trip.bus_id else None
    operator = db.get(Operator, bus.operator_id) if bus else None
    boarding = db.get(Stop, booking.boarding_stop_id)
    dropping = db.get(Stop, booking.drop_stop_id)
    passengers = []
    for row in rows:
        seat = db.get(Seat, row.seat_id)
        details = " · ".join(str(value) for value in (
            f"{row.passenger_age} years" if row.passenger_age else "",
            row.passenger_gender or "",
        ) if value)
        passengers.append(TicketPassenger(
            row.passenger_name, seat.seat_number if seat else "Unavailable", details
        ))
    return TicketSnapshot(
        pnr=booking.pnr, status=booking.status,
        operator=operator.name if operator else "Not provided",
        demo_label=operator.demo_label if operator else "DEMO DATA: simulated service.",
        bus_name=trip.bus_name, bus_type=trip.bus_type,
        origin=route.origin, destination=route.destination,
        travel_date=trip.travel_date.strftime("%d %b %Y"),
        departure=trip.departure_at.strftime("%I:%M %p") if trip.departure_at else "Not provided",
        arrival=trip.arrival_at.strftime("%I:%M %p") if trip.arrival_at else "Not provided",
        boarding=boarding.name if boarding else "Not provided",
        dropping=dropping.name if dropping else "Not provided",
        passengers=tuple(passengers), total_fare_inr=trip.fare_inr * len(rows),
        fare_breakdown=f"{len(rows)} seat(s) at INR {trip.fare_inr:,} each",
        contact=contact_email or booking.passenger_email,
        support="AUVORA Help & Support",
        cancellation_policy="Review the cancellation options in My Bookings.",
    )


def send_ticket_email(ticket: TicketSnapshot, recipient: str, key: str) -> None:
    frontend = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    logo = f"{frontend}/images/auvora-mark-email.png" if frontend else ""
    pdf = base64.b64encode(render_ticket_pdf(ticket)).decode("ascii")
    response = httpx.post(
        "https://api.resend.com/emails",
        headers={"Authorization": f"Bearer {os.environ['RESEND_API_KEY']}",
                 "Idempotency-Key": key},
        json={"from": os.environ["TICKET_EMAIL_FROM"], "to": [recipient],
              "subject": confirmation_subject(ticket),
              "html": confirmation_html(ticket, logo),
              "attachments": [{"filename": f"AUVORA-{ticket.pnr}.pdf",
                               "content": pdf, "content_type": "application/pdf"}]},
        timeout=15,
    )
    response.raise_for_status()


def process_one_ticket_email() -> bool:
    """Process one due job. Return False when the queue has no due work."""
    if not email_configured():
        return False
    with SessionLocal() as db:
        job = db.scalar(select(TicketEmailJob).where(
            TicketEmailJob.sent_at.is_(None),
            TicketEmailJob.failed_at.is_(None),
            TicketEmailJob.next_attempt_at <= utc_now_naive(),
        ).order_by(TicketEmailJob.next_attempt_at).with_for_update(skip_locked=True).limit(1))
        if not job:
            return False
        booking = db.scalar(select(Booking).where(Booking.pnr == job.pnr).order_by(Booking.id))
        if not booking or booking.status != "CONFIRMED":
            db.delete(job)
            db.commit()
            return True
        # Resend retains idempotency keys for 24 hours. Stop before that window
        # closes rather than risk sending a duplicate after an uncertain result.
        if utc_now_naive() - job.created_at >= timedelta(hours=23):
            job.failed_at = utc_now_naive()
            logger.warning("Ticket email job %s expired; manual review required", job.id)
            db.commit()
            return True
        try:
            recipient = job.recipient_email or booking.passenger_email
            send_ticket_email(ticket_snapshot(db, booking, recipient), recipient,
                              f"auvora-confirmation/{job.pnr}")
        except Exception as exc:  # noqa: BLE001 - retry rendering and provider failures
            job.attempts += 1
            permanent = (
                isinstance(exc, httpx.HTTPStatusError)
                and 400 <= exc.response.status_code < 500
                and exc.response.status_code not in {408, 409, 429}
            )
            if permanent:
                job.failed_at = utc_now_naive()
            else:
                job.next_attempt_at = utc_now_naive() + timedelta(
                    seconds=min(3600, 30 * 2 ** min(job.attempts - 1, 7))
                )
            logger.warning("Ticket email attempt failed (job %s, %s)", job.id,
                           type(exc).__name__)
        else:
            job.sent_at = utc_now_naive()
        db.commit()
        return True


async def ticket_email_worker() -> None:
    while True:
        try:
            for _ in range(10):
                if not await asyncio.to_thread(process_one_ticket_email):
                    break
        except Exception as exc:  # noqa: BLE001 - keep the delivery worker running
            logger.warning("Ticket email worker failed (%s)", type(exc).__name__)
        await asyncio.sleep(15)
