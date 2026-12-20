"""Automated tests for Gmail API (HTTPS OAuth 2.0) PDF ticket delivery."""
from __future__ import annotations

import base64
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from email import policy
from email.parser import BytesParser
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.email_service import (
    GMAIL_SEND_URL,
    GOOGLE_TOKEN_URL,
    MAX_EMAIL_ATTEMPTS,
    EmailAttachment,
    EmailAuthenticationError,
    EmailConfigurationError,
    EmailPermanentError,
    EmailTransientError,
    GmailAPIConfig,
    InvalidRecipientError,
    build_booking_confirmation_message,
    build_booking_snapshot,
    claim_next_email_job,
    clear_access_token_cache,
    enqueue_booking_email_job,
    fetch_google_access_token,
    is_gmail_api_configured,
    load_gmail_api_config,
    process_next_email_job,
    send_email_via_gmail_api,
    validate_email_address,
)
from app.main import app
from app.models import (
    Booking,
    BookingEmailJob,
    Bus,
    City,
    Operator,
    Route,
    Seat,
    Stop,
    Trip,
    utc_now_naive,
)
from app.pdf_ticket import render_booking_ticket_pdf, safe_ticket_filename
from app.timeutils import india_now


@pytest.fixture(autouse=True)
def _reset_token_cache():
    clear_access_token_cache()
    yield
    clear_access_token_cache()


def _sample_config() -> GmailAPIConfig:
    return GmailAPIConfig(
        client_id="test-client-id.apps.googleusercontent.com",
        client_secret="test-client-secret-value",
        refresh_token="test-refresh-token-value",
        sender_email="sender@example.com",
    )


def _set_gmail_env(monkeypatch: pytest.MonkeyPatch, **overrides: str | None) -> None:
    defaults = {
        "GOOGLE_CLIENT_ID": "test-client-id.apps.googleusercontent.com",
        "GOOGLE_CLIENT_SECRET": "test-client-secret-value",
        "GOOGLE_REFRESH_TOKEN": "test-refresh-token-value",
        "GOOGLE_SENDER_EMAIL": "sender@example.com",
    }
    defaults.update(overrides)
    for key, value in defaults.items():
        if value is None:
            monkeypatch.delenv(key, raising=False)
        else:
            monkeypatch.setenv(key, value)


def _mock_response(status_code: int, json_data: dict | None = None) -> httpx.Response:
    return httpx.Response(
        status_code=status_code,
        json=json_data if json_data is not None else {},
        request=httpx.Request("POST", "https://example.com"),
    )


def _make_isolated_db(tmp_path):
    db_path = tmp_path / "test_gmail_api.db"
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return engine, factory


def _seed_booking_fixture(factory, *, fare_inr: int = 799, status: str = "CONFIRMED"):
    future_day = india_now().date() + timedelta(days=5)
    departure = datetime.combine(future_day, datetime.min.time()).replace(
        hour=8, minute=30
    )
    arrival = departure + timedelta(hours=5)
    with factory() as db:
        delhi = City(name="Delhi", state="Delhi", active=True)
        jaipur = City(name="Jaipur", state="Rajasthan", active=True)
        db.add_all([delhi, jaipur])
        db.flush()

        route = Route(
            name="Delhi to Jaipur",
            origin="Delhi",
            destination="Jaipur",
            origin_city_id=delhi.id,
            destination_city_id=jaipur.id,
            distance_km=280,
            duration_minutes=300,
            status="ACTIVE",
        )
        operator = Operator(
            name="Auvora Test Operator",
            demo_label="Simulated test service",
            active=True,
        )
        db.add_all([route, operator])
        db.flush()

        boarding = Stop(route_id=route.id, name="Delhi ISBT", sequence=1)
        dropping = Stop(route_id=route.id, name="Jaipur Sindhi Camp", sequence=2)
        bus = Bus(
            operator_id=operator.id,
            registration="TEST-001",
            bus_type="AC Seater",
            total_seats=4,
            seat_layout={"rows": 1, "columns": 4},
            amenities=["Air conditioning"],
            ac_available=True,
            sleeper_available=False,
            active=True,
        )
        db.add_all([boarding, dropping, bus])
        db.flush()

        trip = Trip(
            route_id=route.id,
            bus_id=bus.id,
            bus_name=operator.name,
            travel_date=future_day,
            departure_at=departure,
            arrival_at=arrival,
            fare_inr=fare_inr,
            bus_type="AC Seater",
            active=True,
        )
        db.add(trip)
        db.flush()

        seat1 = Seat(trip_id=trip.id, seat_number="A1", row_number=1, column_number=1)
        seat2 = Seat(trip_id=trip.id, seat_number="A2", row_number=1, column_number=2)
        db.add_all([seat1, seat2])
        db.flush()

        booking1 = Booking(
            pnr="BUS-TESTPNR001",
            trip_id=trip.id,
            seat_id=seat1.id,
            passenger_name="Asha <Verma>",
            passenger_email="asha@example.com",
            passenger_phone="9876543210",
            passenger_age=29,
            passenger_gender="Female",
            boarding_stop_id=boarding.id,
            drop_stop_id=dropping.id,
            status=status,
        )
        booking2 = Booking(
            pnr="BUS-TESTPNR001",
            trip_id=trip.id,
            seat_id=seat2.id,
            passenger_name="Rohan Verma",
            passenger_email="rohan@example.com",
            passenger_phone="9876543211",
            passenger_age=31,
            passenger_gender="Male",
            boarding_stop_id=boarding.id,
            drop_stop_id=dropping.id,
            status=status,
        )
        db.add_all([booking1, booking2])
        db.commit()
        return {
            "trip_id": trip.id,
            "seat_ids": [seat1.id, seat2.id],
            "boarding_stop_id": boarding.id,
            "drop_stop_id": dropping.id,
            "pnr": "BUS-TESTPNR001",
        }


def test_gmail_api_config_loading(monkeypatch: pytest.MonkeyPatch):
    _set_gmail_env(monkeypatch)
    config = load_gmail_api_config()
    assert config.client_id == "test-client-id.apps.googleusercontent.com"
    assert config.sender_email == "sender@example.com"
    assert is_gmail_api_configured() is True


@pytest.mark.parametrize(
    "missing_var",
    [
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "GOOGLE_REFRESH_TOKEN",
        "GOOGLE_SENDER_EMAIL",
    ],
)
def test_missing_gmail_api_credentials(
    monkeypatch: pytest.MonkeyPatch, missing_var: str
):
    _set_gmail_env(monkeypatch, **{missing_var: None})
    assert is_gmail_api_configured() is False
    with pytest.raises(EmailConfigurationError, match=missing_var):
        load_gmail_api_config()


def test_invalid_sender_email(monkeypatch: pytest.MonkeyPatch):
    _set_gmail_env(monkeypatch, GOOGLE_SENDER_EMAIL="bad-email")
    with pytest.raises(EmailConfigurationError, match="GOOGLE_SENDER_EMAIL"):
        load_gmail_api_config()


@pytest.mark.parametrize(
    "bad_email",
    [
        "",
        "not-an-email",
        "a@b",
        "user@example.com\r\nBcc: evil@example.com",
        "Name <a@b.com>",
    ],
)
def test_invalid_recipient_rejected(bad_email: str):
    with pytest.raises(InvalidRecipientError):
        validate_email_address(bad_email)


def test_safe_ticket_filename():
    assert safe_ticket_filename("BUS-AB12CD34EF") == "AUVORA-Ticket-BUS-AB12CD34EF.pdf"
    assert safe_ticket_filename("../bad pnr!") == "AUVORA-Ticket-BADPNR.pdf"


def test_pdf_generation_and_email_attachment(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory, fare_inr=799)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        assert snapshot is not None
        assert snapshot.arrival_time == "1:30 PM IST"
        assert snapshot.bus_registration == "TEST-001"

        pdf_bytes = render_booking_ticket_pdf(snapshot)
        assert pdf_bytes.startswith(b"%PDF-")
        assert pdf_bytes.rstrip().endswith(b"%%EOF")
        assert len(pdf_bytes) > 1500

        message = build_booking_confirmation_message(
            snapshot,
            recipient_email="asha@example.com",
            from_email="sender@example.com",
            attachments=[
                EmailAttachment(
                    filename=safe_ticket_filename(snapshot.pnr),
                    content=pdf_bytes,
                    maintype="application",
                    subtype="pdf",
                )
            ],
        )
        html_part = message.get_body(preferencelist=("html",)).get_content()
        plain_part = message.get_body(preferencelist=("plain",)).get_content()

        for color in ("#351426", "#FFF5ED", "#E9B18C", "#98536A"):
            assert color in html_part
        assert "BUS-TESTPNR001" in html_part
        assert "Auvora Test Operator" in html_part
        assert "Delhi" in html_part and "Jaipur" in html_part
        assert "Delhi ISBT" in html_part and "Jaipur Sindhi Camp" in html_part
        assert "8:30 AM IST" in html_part
        assert "A1, A2" in html_part
        assert "INR 1,598" in html_part
        assert "Asha &lt;Verma&gt;" in html_part
        assert "Asha <Verma>" not in html_part
        assert "Rohan Verma" in plain_part
        assert "DEMO DATA" not in html_part
        assert "DEMO DATA" not in plain_part
        assert "payment" not in html_part.lower()

        attachments = list(message.iter_attachments())
        assert len(attachments) == 1
        assert attachments[0].get_filename() == "AUVORA-Ticket-BUS-TESTPNR001.pdf"
        assert attachments[0].get_content_type() == "application/pdf"
        assert attachments[0].get_payload(decode=True).startswith(b"%PDF-")
    finally:
        engine.dispose()


def test_booking_amount_omitted_when_unavailable(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory, fare_inr=0)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        assert snapshot is not None
        assert snapshot.total_fare_inr is None
        pdf_bytes = render_booking_ticket_pdf(snapshot)
        assert pdf_bytes.startswith(b"%PDF-")
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )
        html_part = message.get_body(preferencelist=("html",)).get_content()
        assert "Booking Amount" not in html_part
    finally:
        engine.dispose()


def test_oauth_token_cache_and_gmail_api_send(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        pdf_bytes = render_booking_ticket_pdf(snapshot)
        message = build_booking_confirmation_message(
            snapshot,
            recipient_email="asha@example.com",
            from_email="sender@example.com",
            attachments=[
                EmailAttachment(
                    filename=safe_ticket_filename(snapshot.pnr),
                    content=pdf_bytes,
                    maintype="application",
                    subtype="pdf",
                )
            ],
        )

        calls = []

        def fake_post(url, **kwargs):
            calls.append((url, kwargs))
            if url == GOOGLE_TOKEN_URL:
                return _mock_response(
                    200, {"access_token": "ya29.mock-token", "expires_in": 3600}
                )
            assert url == GMAIL_SEND_URL
            return _mock_response(200, {"id": "msg-123"})

        with patch("app.email_service.httpx.post", side_effect=fake_post):
            send_email_via_gmail_api(message, config=_sample_config())
            # Second call reuses cached token without hitting token endpoint again.
            send_email_via_gmail_api(message, config=_sample_config())

        token_calls = [c for c in calls if c[0] == GOOGLE_TOKEN_URL]
        send_calls = [c for c in calls if c[0] == GMAIL_SEND_URL]
        assert len(token_calls) == 1
        assert len(send_calls) == 2

        sent_headers = send_calls[0][1]["headers"]
        assert sent_headers["Authorization"] == "Bearer ya29.mock-token"
        raw_mime = base64.urlsafe_b64decode(send_calls[0][1]["json"]["raw"])
        parsed = BytesParser(policy=policy.default).parsebytes(raw_mime)
        assert parsed["To"] == "asha@example.com"
        assert parsed["From"] == "AUVORA <sender@example.com>"
        att = list(parsed.iter_attachments())
        assert len(att) == 1 and att[0].get_content_type() == "application/pdf"
    finally:
        engine.dispose()


def test_gmail_api_refreshes_once_on_401(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )

        token_count = 0
        send_count = 0

        def fake_post(url, **kwargs):
            nonlocal token_count, send_count
            if url == GOOGLE_TOKEN_URL:
                token_count += 1
                return _mock_response(
                    200, {"access_token": f"tok-{token_count}", "expires_in": 3600}
                )
            send_count += 1
            if send_count == 1:
                return _mock_response(401, {"error": "unauthenticated"})
            return _mock_response(200, {"id": "msg-456"})

        with patch("app.email_service.httpx.post", side_effect=fake_post):
            send_email_via_gmail_api(message, config=_sample_config())

        assert token_count == 2
        assert send_count == 2
    finally:
        engine.dispose()


def test_oauth_error_hides_secrets(caplog):
    def fake_post(url, **kwargs):
        return _mock_response(
            400,
            {
                "error": "invalid_grant",
                "error_description": "Bad test-client-secret-value test-refresh-token-value",
            },
        )

    with caplog.at_level(logging.ERROR), patch(
        "app.email_service.httpx.post", side_effect=fake_post
    ):
        with pytest.raises(EmailAuthenticationError, match="invalid_grant") as exc_info:
            fetch_google_access_token(_sample_config())

    assert "test-client-secret-value" not in str(exc_info.value)
    assert "test-refresh-token-value" not in str(exc_info.value)
    assert "test-client-secret-value" not in caplog.text
    assert "test-refresh-token-value" not in caplog.text


def test_gmail_api_transient_and_permanent_errors(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )

        # Timeout -> transient
        with patch(
            "app.email_service.httpx.post",
            side_effect=httpx.TimeoutException("timed out"),
        ):
            with pytest.raises(EmailTransientError):
                send_email_via_gmail_api(message, config=_sample_config())

        # HTTP 503 -> transient
        def fake_503(url, **kwargs):
            if url == GOOGLE_TOKEN_URL:
                return _mock_response(200, {"access_token": "tok", "expires_in": 3600})
            return _mock_response(503)

        with patch("app.email_service.httpx.post", side_effect=fake_503):
            with pytest.raises(EmailTransientError):
                send_email_via_gmail_api(message, config=_sample_config())

        # HTTP 400 -> permanent
        def fake_400(url, **kwargs):
            if url == GOOGLE_TOKEN_URL:
                return _mock_response(200, {"access_token": "tok", "expires_in": 3600})
            return _mock_response(400)

        with patch("app.email_service.httpx.post", side_effect=fake_400):
            with pytest.raises(EmailPermanentError):
                send_email_via_gmail_api(message, config=_sample_config())
    finally:
        engine.dispose()


def test_duplicate_prevention_atomic_claim_and_sent_tracking(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        assert enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)
        assert (
            enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)
            is False
        )

        with factory() as db:
            db.add(
                BookingEmailJob(
                    pnr=fixture["pnr"],
                    recipient_email="asha@example.com",
                    attempts=0,
                    next_attempt_at=utc_now_naive(),
                )
            )
            with pytest.raises(IntegrityError):
                db.commit()
            db.rollback()

        def try_claim(_):
            with factory() as db:
                job = claim_next_email_job(db)
                return job.id if job else None

        with ThreadPoolExecutor(max_workers=2) as pool:
            claims = list(pool.map(try_claim, range(2)))
        assert sum(1 for item in claims if item is not None) == 1

        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            job.locked_at = None
            db.commit()

        send_calls = 0

        def fake_post(url, **kwargs):
            nonlocal send_count_ref
            if url == GOOGLE_TOKEN_URL:
                return _mock_response(200, {"access_token": "tok", "expires_in": 3600})
            send_count_ref += 1
            return _mock_response(200, {"id": "msg-ok"})

        send_count_ref = send_calls
        with patch("app.email_service.httpx.post", side_effect=fake_post):
            assert process_next_email_job(factory, config=_sample_config()) is True
            assert process_next_email_job(factory, config=_sample_config()) is False

        assert send_count_ref == 1
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            assert job.sent_at is not None
            assert job.failed_at is None
            assert job.locked_at is None
            assert job.last_error is None
    finally:
        engine.dispose()


def test_retry_handling_and_permanent_failure(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        assert enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)

        def fake_429(url, **kwargs):
            if url == GOOGLE_TOKEN_URL:
                return _mock_response(200, {"access_token": "tok", "expires_in": 3600})
            return _mock_response(429)

        with patch("app.email_service.httpx.post", side_effect=fake_429):
            for expected_attempt in range(1, MAX_EMAIL_ATTEMPTS):
                assert process_next_email_job(factory, config=_sample_config()) is True
                with factory() as db:
                    job = db.scalar(
                        select(BookingEmailJob).where(
                            BookingEmailJob.pnr == fixture["pnr"]
                        )
                    )
                    assert job.attempts == expected_attempt
                    assert job.failed_at is None
                    assert job.sent_at is None
                    assert job.locked_at is None
                    assert job.next_attempt_at > utc_now_naive()
                    job.next_attempt_at = utc_now_naive() - timedelta(seconds=1)
                    db.commit()

            assert process_next_email_job(factory, config=_sample_config()) is True
            with factory() as db:
                job = db.scalar(
                    select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
                )
                assert job.attempts == MAX_EMAIL_ATTEMPTS
                assert job.failed_at is not None
                assert job.sent_at is None

        # Reset and verify permanent OAuth failure stops retrying on attempt 1.
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            job.attempts = 0
            job.failed_at = None
            job.next_attempt_at = utc_now_naive() - timedelta(seconds=1)
            db.commit()

        clear_access_token_cache()
        with patch(
            "app.email_service.httpx.post",
            return_value=_mock_response(400, {"error": "invalid_grant"}),
        ):
            assert process_next_email_job(factory, config=_sample_config()) is True
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            assert job.attempts == 1
            assert job.failed_at is not None
            assert "invalid_grant" in (job.last_error or "")
    finally:
        engine.dispose()


def test_unconfirmed_booking_does_not_generate_pdf_or_send(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory, status="CANCELLED")
        assert enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)
        with patch("app.email_service.httpx.post") as post_mock, patch(
            "app.email_service.render_booking_ticket_pdf"
        ) as pdf_mock:
            assert process_next_email_job(factory, config=_sample_config()) is True
        post_mock.assert_not_called()
        pdf_mock.assert_not_called()
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            assert job.sent_at is None
            assert job.failed_at is not None
    finally:
        engine.dispose()


def test_post_bookings_enqueues_and_survives_email_failure(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        with factory() as db:
            delhi = City(name="Delhi", state="Delhi", active=True)
            agra = City(name="Agra", state="Uttar Pradesh", active=True)
            db.add_all([delhi, agra])
            db.flush()
            route = Route(
                name="Delhi to Agra",
                origin="Delhi",
                destination="Agra",
                origin_city_id=delhi.id,
                destination_city_id=agra.id,
                distance_km=230,
                duration_minutes=240,
                status="ACTIVE",
            )
            op = Operator(name="Test Lines", demo_label="Demo", active=True)
            db.add_all([route, op])
            db.flush()
            b_stop = Stop(route_id=route.id, name="Delhi Gate", sequence=1)
            d_stop = Stop(route_id=route.id, name="Agra Stand", sequence=2)
            bus = Bus(
                operator_id=op.id,
                registration="API-001",
                bus_type="AC Seater",
                total_seats=2,
                seat_layout={"rows": 1, "columns": 2},
                amenities=[],
                active=True,
            )
            db.add_all([b_stop, d_stop, bus])
            db.flush()
            travel_date = date.today() + timedelta(days=7)
            trip = Trip(
                route_id=route.id,
                bus_id=bus.id,
                bus_name=op.name,
                travel_date=travel_date,
                departure_at=datetime.combine(travel_date, datetime.min.time()).replace(
                    hour=9
                ),
                arrival_at=datetime.combine(travel_date, datetime.min.time()).replace(
                    hour=13
                ),
                fare_inr=500,
                bus_type="AC Seater",
                active=True,
            )
            db.add(trip)
            db.flush()
            seat1 = Seat(trip_id=trip.id, seat_number="A1")
            seat2 = Seat(trip_id=trip.id, seat_number="A2")
            db.add_all([seat1, seat2])
            db.commit()
            ids = {
                "trip_id": trip.id,
                "seat1_id": seat1.id,
                "seat2_id": seat2.id,
                "boarding_stop_id": b_stop.id,
                "drop_stop_id": d_stop.id,
            }

        def override_get_db():
            with factory() as db:
                yield db

        app.dependency_overrides[get_db] = override_get_db
        client = TestClient(app)

        payload = {
            "trip_id": ids["trip_id"],
            "seat_ids": [ids["seat1_id"]],
            "passenger_name": "Fallback Name",
            "passenger_email": "fallback@example.com",
            "passenger_phone": "9999999999",
            "passengers": [
                {
                    "name": "Priya Nair",
                    "age": 26,
                    "gender": "Female",
                    "email": "priya@example.com",
                    "phone": "9876501234",
                }
            ],
            "boarding_stop_id": ids["boarding_stop_id"],
            "drop_stop_id": ids["drop_stop_id"],
        }
        response = client.post("/bookings", json=payload)
        assert response.status_code == 201
        pnr = response.json()["pnr"]
        assert response.json()["status"] == "CONFIRMED"

        with factory() as db:
            job = db.scalar(select(BookingEmailJob).where(BookingEmailJob.pnr == pnr))
            assert job is not None
            assert job.recipient_email == "priya@example.com"

        # Duplicate seat booking fails with 409 and does NOT enqueue a second job.
        dup_response = client.post("/bookings", json=payload)
        assert dup_response.status_code == 409
        with factory() as db:
            assert len(db.scalars(select(BookingEmailJob)).all()) == 1

        # Network/API failure does NOT invalidate the confirmed booking.
        with patch(
            "app.email_service.httpx.post",
            side_effect=httpx.ConnectError("unreachable"),
        ):
            assert process_next_email_job(factory, config=_sample_config()) is True
        with factory() as db:
            booking = db.scalar(select(Booking).where(Booking.pnr == pnr))
            assert booking is not None and booking.status == "CONFIRMED"

        # Schema-missing queue failure does NOT block booking creation.
        payload2 = {
            **payload,
            "seat_ids": [ids["seat2_id"]],
            "passengers": [
                {
                    "name": "Kabir Sen",
                    "age": 34,
                    "gender": "Male",
                    "email": "kabir@example.com",
                    "phone": "9876505678",
                }
            ],
        }
        with patch("app.email_service.email_job_schema_ready", return_value=False):
            resp2 = client.post("/bookings", json=payload2)
        assert resp2.status_code == 201
        assert resp2.json()["status"] == "CONFIRMED"
        with factory() as db:
            assert len(db.scalars(select(BookingEmailJob)).all()) == 1
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
