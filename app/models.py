from datetime import UTC, date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utc_now_naive() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class City(Base):
    __tablename__ = "cities"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    state: Mapped[str] = mapped_column(String(100))
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))


class Route(Base):
    __tablename__ = "routes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    origin: Mapped[str] = mapped_column(String(100))
    destination: Mapped[str] = mapped_column(String(100))
    origin_city_id: Mapped[int | None] = mapped_column(ForeignKey("cities.id"), nullable=True)
    destination_city_id: Mapped[int | None] = mapped_column(ForeignKey("cities.id"), nullable=True)
    distance_km: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", server_default=text("'ACTIVE'"))
    __table_args__ = (UniqueConstraint("origin", "destination", name="uq_route_direction"),)


class Stop(Base):
    __tablename__ = "stops"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("routes.id"))
    name: Mapped[str] = mapped_column(String(100))
    sequence: Mapped[int] = mapped_column(Integer)
    __table_args__ = (Index("uq_route_stop_sequence", "route_id", "sequence", unique=True),)


class Operator(Base):
    __tablename__ = "operators"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    demo_label: Mapped[str] = mapped_column(String(100), default="Simulated demo inventory", server_default=text("'Simulated demo inventory'"))
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))


class Bus(Base):
    __tablename__ = "buses"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    operator_id: Mapped[int] = mapped_column(ForeignKey("operators.id"))
    registration: Mapped[str] = mapped_column(String(30), unique=True)
    bus_type: Mapped[str] = mapped_column(String(40))
    total_seats: Mapped[int] = mapped_column(Integer)
    seat_layout: Mapped[dict] = mapped_column(JSON)
    amenities: Mapped[list] = mapped_column(JSON)
    ac_available: Mapped[bool] = mapped_column(Boolean, default=True)
    sleeper_available: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))


class Trip(Base):
    __tablename__ = "trips"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("routes.id"))
    bus_name: Mapped[str] = mapped_column(String(100))
    travel_date: Mapped[date] = mapped_column(Date)
    bus_id: Mapped[int | None] = mapped_column(ForeignKey("buses.id"), nullable=True)
    departure_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    arrival_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    fare_inr: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    bus_type: Mapped[str] = mapped_column(String(40), default="AC Seater", server_default=text("'AC Seater'"))
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    __table_args__ = (
        Index("ix_trips_route_date_active", "route_id", "travel_date", "active"),
        Index("ux_trip_bus_schedule", "bus_id", "travel_date", "departure_at", unique=True),
        Index("uq_demo_route_departure", "route_id", "travel_date", "departure_at", unique=True,
              sqlite_where=text("bus_id IS NULL AND departure_at IS NOT NULL"),
              postgresql_where=text("bus_id IS NULL AND departure_at IS NOT NULL")),
    )


class Seat(Base):
    __tablename__ = "seats"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey("trips.id"))
    seat_number: Mapped[str] = mapped_column(String(10))
    row_number: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    column_number: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    seat_type: Mapped[str] = mapped_column(String(30), default="Seater", server_default=text("'Seater'"))
    deck: Mapped[str] = mapped_column(String(20), default="lower", server_default=text("'lower'"))
    __table_args__ = (Index("uq_trip_seat_number", "trip_id", "seat_number", unique=True),)


class PassengerAccount(Base):
    __tablename__ = "passenger_accounts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(15), nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(256), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)


class PassengerIdentity(Base):
    __tablename__ = "passenger_identities"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("passenger_accounts.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(30))
    subject: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(254))
    __table_args__ = (UniqueConstraint("provider", "subject", name="uq_passenger_identity_provider_subject"),)


class PassengerSession(Base):
    __tablename__ = "passenger_sessions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("passenger_accounts.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)


class OAuthAttempt(Base):
    __tablename__ = "oauth_attempts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    state_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    code_verifier: Mapped[str] = mapped_column(String(128))
    nonce: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)


class SavedPassenger(Base):
    __tablename__ = "saved_passengers"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("passenger_accounts.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    age: Mapped[int] = mapped_column(Integer)
    gender: Mapped[str] = mapped_column(String(20))
    label: Mapped[str] = mapped_column(String(30), default="Other", server_default=text("'Other'"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)


class Booking(Base):
    __tablename__ = "bookings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    pnr: Mapped[str] = mapped_column(String(30), index=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey("trips.id"))
    seat_id: Mapped[int] = mapped_column(ForeignKey("seats.id"))
    passenger_name: Mapped[str] = mapped_column(String(100))
    passenger_email: Mapped[str] = mapped_column(String(150))
    passenger_phone: Mapped[str] = mapped_column(String(15))
    passenger_age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    passenger_gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    passenger_account_id: Mapped[int | None] = mapped_column(ForeignKey("passenger_accounts.id", ondelete="SET NULL"), nullable=True, index=True)
    boarding_stop_id: Mapped[int] = mapped_column(ForeignKey("stops.id"))
    drop_stop_id: Mapped[int] = mapped_column(ForeignKey("stops.id"))
    status: Mapped[str] = mapped_column(String(20), default="CONFIRMED")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)
    __table_args__ = (Index("uq_active_trip_seat", "trip_id", "seat_id", unique=True, sqlite_where=text("status = 'CONFIRMED'"), postgresql_where=text("status = 'CONFIRMED'")),)


class BookingEmailJob(Base):
    """Persistent confirmation email queue reusing the existing ticket_email_jobs table."""

    __tablename__ = "ticket_email_jobs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    pnr: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    recipient_email: Mapped[str | None] = mapped_column(String(150), nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive, index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    failed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    locked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_error: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now_naive)
