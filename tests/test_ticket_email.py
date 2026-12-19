import base64
from datetime import date, timedelta

import httpx
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app import ticket_email
from app.database import Base
from app.models import Booking, Route, Seat, Stop, TicketEmailJob, Trip, utc_now_naive


@pytest.fixture
def email_database(monkeypatch):
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    with factory() as db:
        db.add_all([
            Route(id=1, name="Delhi Jaipur", origin="Delhi", destination="Jaipur"),
            Trip(id=1, route_id=1, travel_date=date(2030, 1, 1),
                 bus_name="Express", fare_inr=560),
            Seat(id=1, trip_id=1, seat_number="A1"),
            Stop(id=1, route_id=1, name="Delhi Stand", sequence=1),
            Stop(id=2, route_id=1, name="Jaipur Stand", sequence=2),
            Booking(pnr="BUS-TEST", trip_id=1, seat_id=1, passenger_name="Alex",
                    passenger_email="alex@example.com", passenger_phone="1234567890",
                    boarding_stop_id=1, drop_stop_id=2, status="CONFIRMED"),
            TicketEmailJob(pnr="BUS-TEST"),
        ])
        db.commit()
    monkeypatch.setattr(ticket_email, "SessionLocal", factory)
    monkeypatch.setenv("RESEND_API_KEY", "test-placeholder")
    monkeypatch.setenv("TICKET_EMAIL_FROM", "AUVORA <tickets@example.com>")
    yield factory
    engine.dispose()


def test_delivery_is_recorded_once(email_database, monkeypatch):
    sent = []
    monkeypatch.setattr(ticket_email, "send_ticket_email",
                        lambda *args: sent.append(args))
    assert ticket_email.process_one_ticket_email()
    assert not ticket_email.process_one_ticket_email()
    assert len(sent) == 1
    ticket, recipient, _ = sent[0]
    assert ticket.passengers[0].seat == "A1"
    assert ticket.total_fare_inr == 560
    assert recipient == "alex@example.com"


def test_failed_delivery_keeps_booking_confirmed(email_database, monkeypatch):
    def fail(*_args):
        raise RuntimeError("delivery failed")

    monkeypatch.setattr(ticket_email, "send_ticket_email", fail)
    assert ticket_email.process_one_ticket_email()
    with Session(email_database.kw["bind"]) as db:
        assert db.scalar(select(Booking)).status == "CONFIRMED"
        job = db.scalar(select(TicketEmailJob))
        assert job.attempts == 1
        assert job.sent_at is None


def test_provider_payload_includes_pdf(email_database, monkeypatch):
    captured = {}

    def post(url, **kwargs):
        captured.update(kwargs)
        return httpx.Response(200, request=httpx.Request("POST", url))

    monkeypatch.setattr(ticket_email.httpx, "post", post)
    with email_database() as db:
        booking = db.scalar(select(Booking))
        ticket_email.send_ticket_email(ticket_email.ticket_snapshot(db, booking),
                                       booking.passenger_email, "test-confirmation")
    payload = captured["json"]
    assert payload["to"] == ["alex@example.com"]
    assert "Delhi" in payload["html"]
    assert base64.b64decode(payload["attachments"][0]["content"]).startswith(b"%PDF-")
    assert captured["headers"]["Idempotency-Key"] == "test-confirmation"


def test_expired_job_is_not_sent(email_database, monkeypatch):
    with email_database() as db:
        job = db.scalar(select(TicketEmailJob))
        job.created_at = utc_now_naive() - timedelta(hours=24)
        db.commit()
    sent = []
    monkeypatch.setattr(ticket_email, "send_ticket_email", lambda *args: sent.append(args))
    assert ticket_email.process_one_ticket_email()
    assert not ticket_email.process_one_ticket_email()
    assert not sent
    with email_database() as db:
        assert db.scalar(select(TicketEmailJob)).failed_at is not None
        assert db.scalar(select(Booking)).status == "CONFIRMED"


def test_permanent_provider_error_stops_retries(email_database, monkeypatch):
    def fail(*_args):
        response = httpx.Response(422, request=httpx.Request("POST", "https://example.com"))
        response.raise_for_status()

    monkeypatch.setattr(ticket_email, "send_ticket_email", fail)
    assert ticket_email.process_one_ticket_email()
    assert not ticket_email.process_one_ticket_email()
    with email_database() as db:
        assert db.scalar(select(TicketEmailJob)).failed_at is not None


def test_transient_failure_retries_with_same_key(email_database, monkeypatch):
    keys = []

    def fail_once(_ticket, _recipient, key):
        keys.append(key)
        if len(keys) == 1:
            raise httpx.ConnectError("temporary failure")

    monkeypatch.setattr(ticket_email, "send_ticket_email", fail_once)
    assert ticket_email.process_one_ticket_email()
    assert not ticket_email.process_one_ticket_email()
    with email_database() as db:
        job = db.scalar(select(TicketEmailJob))
        job.next_attempt_at = utc_now_naive()
        db.commit()
    assert ticket_email.process_one_ticket_email()
    assert keys == ["auvora-confirmation/BUS-TEST"] * 2
    assert not ticket_email.process_one_ticket_email()


def test_uses_booking_contact_when_different_from_passenger(email_database, monkeypatch):
    with email_database() as db:
        job = db.scalar(select(TicketEmailJob))
        job.recipient_email = "contact@example.com"
        db.commit()
    sent = []
    monkeypatch.setattr(ticket_email, "send_ticket_email", lambda *args: sent.append(args))
    assert ticket_email.process_one_ticket_email()
    assert sent[0][1] == "contact@example.com"
    assert sent[0][0].contact == "contact@example.com"
