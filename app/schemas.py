import re
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class RouteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    origin: str
    destination: str
    origin_city_id: int | None = None
    destination_city_id: int | None = None
    distance_km: int = 0
    duration_minutes: int = 0
    status: str = "ACTIVE"


class CityResponse(BaseModel):
    id: int
    name: str
    state: str
    active: bool


class TripSearchResponse(BaseModel):
    id: int
    route_id: int
    bus_name: str
    travel_date: date
    departure_at: datetime | None = None
    arrival_at: datetime | None = None
    fare_inr: int = 0
    bus_type: str = "AC Seater"
    operator_name: str = "Demo operator"
    demo_label: str = "Simulated demonstration inventory"
    registration: str | None = None
    total_seats: int = 0
    available_seats: int = 0
    distance_km: int = 0
    duration_minutes: int = 0
    amenities: list[str] = Field(default_factory=list)
    active: bool = True


class TripResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    route_id: int
    bus_name: str
    travel_date: date
    departure_at: datetime | None = None
    arrival_at: datetime | None = None
    fare_inr: int = 0
    bus_type: str = "AC Seater"
    active: bool = True


class SeatResponse(BaseModel):
    id: int
    seat_number: str
    available: bool
    row_number: int = 0
    column_number: int = 0
    seat_type: str = "Seater"
    deck: str = "lower"


class PassengerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    age: int = Field(ge=1, le=120)
    gender: str = Field(min_length=1, max_length=20)
    email: str
    phone: str = Field(pattern=r"^\d{10,15}$")

    @field_validator("email")
    @classmethod
    def validate_passenger_email(cls, value):
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Invalid email address")
        return value

    @field_validator("name")
    @classmethod
    def validate_passenger_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Passenger name cannot be empty")
        return value


class BookingCreate(BaseModel):
    trip_id: int
    seat_id: int | None = None
    seat_ids: list[int] = Field(default_factory=list)
    passenger_name: str = Field(min_length=2, max_length=100)
    passenger_email: str
    passenger_phone: str = Field(pattern=r"^\d{10,15}$")
    passengers: list[PassengerCreate] = Field(default_factory=list, max_length=6)
    boarding_stop_id: int
    drop_stop_id: int

    @model_validator(mode="after")
    def validate_seat_selection(self):
        selected = self.seat_ids or ([self.seat_id] if self.seat_id is not None else [])
        if not selected:
            raise ValueError("Choose at least one seat")
        if len(selected) != len(set(selected)):
            raise ValueError("Seat selection contains duplicates")
        if len(selected) > 6:
            raise ValueError("A booking can include up to six seats")
        if self.passengers and len(self.passengers) != len(selected):
            raise ValueError("Provide passenger details for each selected seat")
        self.seat_ids = selected
        self.seat_id = selected[0]
        return self

    @field_validator("passenger_email")
    @classmethod
    def validate_email(cls, value):
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Invalid email address")
        return value

    @field_validator("passenger_name")
    @classmethod
    def validate_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Passenger name cannot be empty")
        return value


class CityCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)


class BookingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    pnr: str
    trip_id: int
    seat_id: int
    passenger_name: str
    passenger_email: str
    passenger_phone: str
    boarding_stop_id: int
    drop_stop_id: int
    status: str
    seat_ids: list[int] = Field(default_factory=list)
    seat_numbers: list[str] = Field(default_factory=list)
    total_fare_inr: int | None = None
    passengers: list[dict] = Field(default_factory=list)


class AccountRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(max_length=254)
    phone: str = Field(pattern=r"^\d{10,15}$")
    password: str = Field(min_length=10, max_length=128)

    @field_validator("full_name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter your full name")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().casefold()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value


class AccountLogin(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().casefold()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value


class AccountProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(pattern=r"^\d{10,15}$")

    @field_validator("full_name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter your full name")
        return value


class SavedPassengerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    age: int = Field(ge=1, le=120)
    gender: str = Field(min_length=1, max_length=20)
    label: str = Field(default="Other", max_length=30)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter a passenger name")
        return value

    @field_validator("gender")
    @classmethod
    def normalize_gender(cls, value: str) -> str:
        value = value.strip()
        if value not in {"Female", "Male", "Non-binary", "Prefer not to say"}:
            raise ValueError("Choose a valid gender option")
        return value

    @field_validator("label")
    @classmethod
    def normalize_label(cls, value: str) -> str:
        value = value.strip() or "Other"
        if value not in {"Self", "Family", "Other"}:
            raise ValueError("Choose Self, Family, or Other")
        return value


class BookingClaim(BaseModel):
    pnr: str = Field(min_length=6, max_length=30)
    contact: str = Field(min_length=5, max_length=150)

    @field_validator("pnr")
    @classmethod
    def normalize_pnr(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("contact")
    @classmethod
    def normalize_contact(cls, value: str) -> str:
        return value.strip().casefold()
