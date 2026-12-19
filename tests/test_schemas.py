
import pytest
from pydantic import ValidationError

from app.schemas import (
    AccountLogin,
    AccountRegister,
    BookingCreate,
    PassengerCreate,
    SavedPassengerCreate,
)


def test_passenger_valid_data():
    passenger = PassengerCreate(
        name="Rahul Sharma",
        email="rahul@example.com",
        phone="9876543210",
        age=25,
        gender="Male",
    )
    assert passenger.name == "Rahul Sharma"


def test_passenger_invalid_email():
    with pytest.raises(ValidationError):
        PassengerCreate(
            name="Rahul Sharma",
            email="invalid-email",
            phone="9876543210",
            age=25,
            gender="Male",
        )


def test_passenger_invalid_phone():
    with pytest.raises(ValidationError):
        PassengerCreate(
            name="Rahul Sharma",
            email="rahul@example.com",
            phone="123",
            age=25,
            gender="Male",
        )


def test_booking_requires_seats():
    with pytest.raises(ValidationError):
        BookingCreate(trip_id=1)


def test_booking_rejects_duplicate_seats():
    with pytest.raises(ValidationError):
        BookingCreate(
            trip_id=1,
            seat_ids=[1, 1],
        )


def test_booking_rejects_more_than_six_seats():
    with pytest.raises(ValidationError):
        BookingCreate(
            trip_id=1,
            seat_ids=[1, 2, 3, 4, 5, 6, 7],
        )



def test_booking_accepts_valid_seats():
    booking = BookingCreate(
        trip_id=1,
        seat_ids=[1],
        passenger_name="Rahul Sharma",
        passenger_email="rahul@example.com",
        passenger_phone="9876543210",
        boarding_stop_id=1,
        drop_stop_id=2,
    )
    assert booking.trip_id == 1



def test_account_registration_normalizes_email():
    account = AccountRegister(
        full_name="Rahul Sharma",
        email="RAHUL@EXAMPLE.COM",
        phone="9876543210",
        password="StrongPass123",
    )
    assert account.email == "rahul@example.com"


def test_account_login_normalizes_email():
    account = AccountLogin(
        email="RAHUL@EXAMPLE.COM",
        password="StrongPass123",
    )
    assert account.email == "rahul@example.com"


def test_saved_passenger_rejects_invalid_gender():
    with pytest.raises(ValidationError):
        SavedPassengerCreate(
            name="Rahul Sharma",
            gender="Invalid",
        )
