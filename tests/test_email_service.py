"""Automated tests for Gmail SMTP confirmation emails using mocked SMTP."""
from __future__ import annotations

import logging
import smtplib
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.email_service import (
    MAX_EMAIL_ATTEMPTS,
    EmailAuthenticationError,
    EmailConfigurationError,
    EmailPermanentError,
    EmailTransientError,
    InvalidRecipientError,
    SMTPConfig,
    build_booking_confirmation_message,
    build_booking_snapshot,
    claim_next_email_job,
    enqueue_booking_email_job,
    is_smtp_configured,
    load_smtp_config,
    process_next_email_job,
    send_email,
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
from app.timeutils import india_now


def _sample_config() -> SMTPConfig:
    return SMTPConfig(
        host="smtp.gmail.com",
        port=587,
        username="sender@example.com",
        password="test-app-password-secret",
        from_email="sender@example.com",
    )


def _set_smtp_env(monkeypatch: pytest.MonkeyPatch, **overrides: str | None) -> None:
    defaults = {
        "SMTP_HOST": "smtp.gmail.com",
        "SMTP_PORT": "587",
        "SMTP_USERNAME": "sender@example.com",
        "SMTP_PASSWORD": "test-app-password-secret",
        "SMTP_FROM_EMAIL": "sender@example.com",
    }
    defaults.update(overrides)
    for key, value in defaults.items():
        if value is None:
            monkeypatch.delenv(key, raising=False)
        else:
            monkeypatch.setenv(key, value)


def _make_isolated_db(tmp_path):
    db_path = tmp_path / "test_email.db"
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
            "travel_date": future_day,
        }


def test_smtp_config_loading(monkeypatch: pytest.MonkeyPatch):
    _set_smtp_env(monkeypatch, SMTP_PORT="587")
    config = load_smtp_config()
    assert config.host == "smtp.gmail.com"
    assert config.port == 587
    assert config.username == "sender@example.com"
    assert config.from_email == "sender@example.com"
    assert is_smtp_configured() is True


@pytest.mark.parametrize(
    "missing_var",
    ["SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM_EMAIL"],
)
def test_missing_smtp_credentials(monkeypatch: pytest.MonkeyPatch, missing_var: str):
    _set_smtp_env(monkeypatch, **{missing_var: None})
    assert is_smtp_configured() is False
    with pytest.raises(EmailConfigurationError, match=missing_var):
        load_smtp_config()


def test_invalid_smtp_port_and_from_email(monkeypatch: pytest.MonkeyPatch):
    _set_smtp_env(monkeypatch, SMTP_PORT="not-a-number")
    with pytest.raises(EmailConfigurationError, match="SMTP_PORT"):
        load_smtp_config()

    _set_smtp_env(monkeypatch, SMTP_FROM_EMAIL="invalid-email")
    with pytest.raises(EmailConfigurationError, match="SMTP_FROM_EMAIL"):
        load_smtp_config()


@pytest.mark.parametrize(
    "bad_email",
    ["", "not-an-email", "a@b", "user@example.com\r\nBcc: evil@example.com", "Name <a@b.com>"],
)
def test_invalid_recipient_rejected(bad_email: str):
    with pytest.raises(InvalidRecipientError):
        validate_email_address(bad_email)


def test_successful_smtp_auth_and_delivery(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory, fare_inr=799)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        assert snapshot is not None
        message = build_booking_confirmation_message(
            snapshot,
            recipient_email="asha@example.com",
            from_email="sender@example.com",
        )
        assert message.get_payload(decode=False)
        html_part = message.get_body(preferencelist=("html",)).get_content()
        plain_part = message.get_body(preferencelist=("plain",)).get_content()

        # Real DB values, AUVORA palette, HTML escaping, no PDF, no fake payment text.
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
        assert "payment" not in html_part.lower()
        assert list(message.iter_attachments()) == []

        mock_smtp = MagicMock()
        mock_smtp.__enter__.return_value = mock_smtp
        with patch("app.email_service.smtplib.SMTP", return_value=mock_smtp) as cls:
            send_email(message, "asha@example.com", config=_sample_config())

        cls.assert_called_once_with("smtp.gmail.com", 587, timeout=15.0)
        assert mock_smtp.ehlo.call_count == 2
        mock_smtp.starttls.assert_called_once()
        mock_smtp.login.assert_called_once_with(
            "sender@example.com", "test-app-password-secret"
        )
        mock_smtp.send_message.assert_called_once()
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
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )
        html_part = message.get_body(preferencelist=("html",)).get_content()
        assert "Booking Amount" not in html_part
    finally:
        engine.dispose()


def test_smtp_connection_failure(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )
        with patch(
            "app.email_service.smtplib.SMTP",
            side_effect=TimeoutError("timed out"),
        ):
            with pytest.raises(EmailTransientError):
                send_email(message, "asha@example.com", config=_sample_config())
    finally:
        engine.dispose()


def test_smtp_authentication_failure_hides_password(tmp_path, caplog):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )
        mock_smtp = MagicMock()
        mock_smtp.__enter__.return_value = mock_smtp
        mock_smtp.login.side_effect = smtplib.SMTPAuthenticationError(
            535, b"Bad credentials test-app-password-secret"
        )
        with caplog.at_level(logging.ERROR), patch(
            "app.email_service.smtplib.SMTP", return_value=mock_smtp
        ):
            with pytest.raises(EmailAuthenticationError) as exc_info:
                send_email(message, "asha@example.com", config=_sample_config())

        assert "test-app-password-secret" not in str(exc_info.value)
        assert "test-app-password-secret" not in caplog.text
    finally:
        engine.dispose()


def test_duplicate_email_prevention_and_atomic_claim(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        assert enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)
        assert (
            enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)
            is False
        )

        # Verify DB-level unique PNR constraint directly.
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

        # Two concurrent workers must not both claim the same job.
        def try_claim(_):
            with factory() as db:
                job = claim_next_email_job(db)
                return job.id if job else None

        with ThreadPoolExecutor(max_workers=2) as pool:
            claims = list(pool.map(try_claim, range(2)))
        assert sum(1 for item in claims if item is not None) == 1

        # Reset lock, send once, and verify subsequent processing skips it.
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            job.locked_at = None
            db.commit()

        mock_smtp = MagicMock()
        mock_smtp.__enter__.return_value = mock_smtp
        with patch("app.email_service.smtplib.SMTP", return_value=mock_smtp):
            assert process_next_email_job(factory, config=_sample_config()) is True
            assert process_next_email_job(factory, config=_sample_config()) is False
        assert mock_smtp.send_message.call_count == 1
    finally:
        engine.dispose()


def test_retry_handling_and_permanent_failure(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        assert enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)

        # Transient failure retries with backoff until MAX_EMAIL_ATTEMPTS.
        with patch(
            "app.email_service.smtplib.SMTP",
            side_effect=smtplib.SMTPConnectError(421, b"Try again later"),
        ):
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

            # Final attempt marks permanently failed.
            assert process_next_email_job(factory, config=_sample_config()) is True
            with factory() as db:
                job = db.scalar(
                    select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
                )
                assert job.attempts == MAX_EMAIL_ATTEMPTS
                assert job.failed_at is not None
                assert job.sent_at is None

        # Permanent error stops retrying immediately on attempt 1.
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            job.attempts = 0
            job.failed_at = None
            job.next_attempt_at = utc_now_naive() - timedelta(seconds=1)
            db.commit()

        mock_smtp = MagicMock()
        mock_smtp.__enter__.return_value = mock_smtp
        mock_smtp.login.side_effect = smtplib.SMTPAuthenticationError(
            535, b"Bad credentials"
        )
        with patch("app.email_service.smtplib.SMTP", return_value=mock_smtp):
            assert process_next_email_job(factory, config=_sample_config()) is True
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            assert job.attempts == 1
            assert job.failed_at is not None
            assert job.last_error == "SMTP authentication failed"
    finally:
        engine.dispose()


def test_unconfirmed_booking_does_not_send_email(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory, status="CANCELLED")
        assert enqueue_booking_email_job(fixture["pnr"], "asha@example.com", factory)
        with patch("app.email_service.smtplib.SMTP") as smtp_cls:
            assert process_next_email_job(factory, config=_sample_config()) is True
        smtp_cls.assert_not_called()
        with factory() as db:
            job = db.scalar(
                select(BookingEmailJob).where(BookingEmailJob.pnr == fixture["pnr"])
            )
            assert job.sent_at is None
            assert job.failed_at is not None
    finally:
        engine.dispose()


def test_post_bookings_enqueues_email_and_survives_email_failure(tmp_path):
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

        # Confirm POST /bookings uses persisted primary passenger email (passengers[0].email).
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

        # Failed booking (duplicate seat -> 409) does NOT enqueue another email job.
        dup_response = client.post("/bookings", json=payload)
        assert dup_response.status_code == 409
        with factory() as db:
            assert len(db.scalars(select(BookingEmailJob)).all()) == 1

        # SMTP failure must NOT invalidate the confirmed booking.
        with patch(
            "app.email_service.smtplib.SMTP",
            side_effect=OSError("Network unreachable"),
        ):
            assert process_next_email_job(factory, config=_sample_config()) is True
        with factory() as db:
            booking = db.scalar(select(Booking).where(Booking.pnr == pnr))
            assert booking is not None and booking.status == "CONFIRMED"

        # Even if enqueue fails completely, POST /bookings still confirms seat2.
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
        with patch(
            "app.email_service.email_job_schema_ready",
            return_value=False,
        ):
            resp2 = client.post("/bookings", json=payload2)
        assert resp2.status_code == 201
        assert resp2.json()["status"] == "CONFIRMED"
        with factory() as db:
            assert len(db.scalars(select(BookingEmailJob)).all()) == 1
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_permanent_smtp_recipient_refused(tmp_path):
    engine, factory = _make_isolated_db(tmp_path)
    try:
        fixture = _seed_booking_fixture(factory)
        with factory() as db:
            snapshot = build_booking_snapshot(db, fixture["pnr"])
        message = build_booking_confirmation_message(
            snapshot, "asha@example.com", "sender@example.com"
        )
        mock_smtp = MagicMock()
        mock_smtp.__enter__.return_value = mock_smtp
        mock_smtp.send_message.side_effect = smtplib.SMTPRecipientsRefused({})
        with patch("app.email_service.smtplib.SMTP", return_value=mock_smtp):
            with pytest.raises(EmailPermanentError):
                send_email(message, "asha@example.com", config=_sample_config())
    finally:
        engine.dispose()
