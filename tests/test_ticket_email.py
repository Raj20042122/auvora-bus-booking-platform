from datetime import date

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app import ticket_email
from app.database import Base
from app.models import Booking, Route, Seat, Stop, TicketEmailJob, Trip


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
