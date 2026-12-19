import re
from datetime import date, timedelta
from pathlib import Path

import pytest


def test_home(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["status"] == "running"


def test_home_serves_frontend_for_browser(client):
    response = client.get("/", headers={"accept": "text/html"})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "<html" in response.text.lower()


def test_frontend_routes_support_client_side_refresh(client):
    response = client.get("/bookings", headers={"accept": "text/html"})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")


def test_built_react_assets_are_served_when_available(client):
    frontend_index = Path(__file__).parents[1] / "frontend" / "dist" / "index.html"
    if not frontend_index.is_file():
        pytest.skip("React production build is not present in this test environment")

    response = client.get("/", headers={"accept": "text/html"})
    assert response.status_code == 200
    assert "id=\"root\"" in response.text
    assets = re.findall(r'(?:src|href)="(/assets/[^\"]+)"', response.text)
    assert assets
    for asset in assets:
        asset_response = client.get(asset)
        assert asset_response.status_code == 200


def test_health(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_readiness(client):
    response = client.get("/ready")

    assert response.status_code == 200
    assert response.json()["database"] == "connected"


def test_get_routes(client):
    response = client.get("/routes")

    assert response.status_code == 200
    assert len(response.json()) > 0


def test_get_route_stops(client):
    response = client.get("/routes/1/stops")

    assert response.status_code == 200
    stops = response.json()
    assert [stop["sequence"] for stop in stops] == sorted(
        stop["sequence"] for stop in stops
    )
    assert stops[0]["name"] == "Delhi ISBT"
    assert stops[-1]["name"] == "Chandigarh"


def test_get_trips(client):
    response = client.get("/trips")

    assert response.status_code == 200
    assert len(response.json()) > 0


def test_get_seats(client):
    response = client.get("/trips/1/seats")

    assert response.status_code == 200
    assert len(response.json()) >= 10

    for seat in response.json():
        assert seat["available"] is True


def test_create_booking(client):

    booking_data = {
        "trip_id": 1,
        "seat_id": 1,
        "passenger_name": "Raj Kumar",
        "passenger_email": "raj@example.com",
        "passenger_phone": "9876543210",
        "boarding_stop_id": 1,
        "drop_stop_id": 4
    }

    response = client.post("/bookings", json=booking_data)

    assert response.status_code == 201
    assert response.json()["pnr"].startswith("BUS-")
    assert response.json()["status"] == "CONFIRMED"


def test_duplicate_booking(client):

    booking_data = {
        "trip_id": 1,
        "seat_id": 1,
        "passenger_name": "Raj Kumar",
        "passenger_email": "raj@example.com",
        "passenger_phone": "9876543210",
        "boarding_stop_id": 1,
        "drop_stop_id": 4
    }

    first = client.post("/bookings", json=booking_data)

    second = client.post("/bookings", json=booking_data)

    assert first.status_code == 201
    assert second.status_code == 409


def test_cancel_booking(client):

    booking_data = {
        "trip_id": 1,
        "seat_id": 1,
        "passenger_name": "Raj Kumar",
        "passenger_email": "raj@example.com",
        "passenger_phone": "9876543210",
        "boarding_stop_id": 1,
        "drop_stop_id": 4
    }

    booking = client.post("/bookings", json=booking_data)

    pnr = booking.json()["pnr"]

    response = client.patch(f"/bookings/{pnr}/cancel")

    assert response.status_code == 200
    assert response.json()["status"] == "CANCELLED"


def test_cancelled_seat_can_be_booked_again(client):

    booking_data = {
        "trip_id": 1,
        "seat_id": 1,
        "passenger_name": "Raj Kumar",
        "passenger_email": "raj@example.com",
        "passenger_phone": "9876543210",
        "boarding_stop_id": 1,
        "drop_stop_id": 4
    }

    first = client.post("/bookings", json=booking_data)

    pnr = first.json()["pnr"]

    client.patch(f"/bookings/{pnr}/cancel")

    second = client.post("/bookings", json=booking_data)

    assert second.status_code == 201


def test_invalid_passenger_phone(client):

    booking_data = {
        "trip_id": 1,
        "seat_id": 1,
        "passenger_name": "Raj Kumar",
        "passenger_email": "raj@example.com",
        "passenger_phone": "123",
        "boarding_stop_id": 1,
        "drop_stop_id": 4
    }

    response = client.post("/bookings", json=booking_data)

    assert response.status_code == 422


def test_invalid_boarding_drop_order(client):

    booking_data = {
        "trip_id": 1,
        "seat_id": 1,
        "passenger_name": "Raj Kumar",
        "passenger_email": "raj@example.com",
        "passenger_phone": "9876543210",
        "boarding_stop_id": 4,
        "drop_stop_id": 1
    }

    response = client.post("/bookings", json=booking_data)

    assert response.status_code == 400


def test_demo_cities_and_routes_are_populated(client):
    cities = client.get("/cities").json()
    routes = client.get("/routes").json()
    assert len(cities) == 18
    assert len(routes) >= 58
    assert {city["name"] for city in cities} >= {"Delhi", "Jammu", "Ajmer"}


@pytest.mark.parametrize("origin,destination", [
    ("Delhi", "Chandigarh"), ("Delhi", "Jaipur"), ("Chandigarh", "Amritsar"), ("Chandigarh", "Delhi")
])
def test_search_tomorrow_popular_and_reverse_routes(client, origin, destination):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    response = client.get("/trips", params={"origin": origin, "destination": destination, "travel_date": tomorrow})
    assert response.status_code == 200
    assert len(response.json()) >= 2
    assert all(item["available_seats"] > 0 and item["fare_inr"] > 0 for item in response.json())


def test_any_valid_city_pair_is_searchable_and_past_date_is_rejected(client):
    from app.timeutils import india_now

    any_pair = client.get("/trips", params={"origin": "Noida", "destination": "Ajmer", "travel_date": (india_now().date() + timedelta(days=1)).isoformat()})
    past = client.get("/trips", params={"origin": "Delhi", "destination": "Jaipur", "travel_date": "2000-01-01"})
    assert any_pair.status_code == 200 and any_pair.json()
    assert all(trip["available_seats"] > 0 and trip["fare_inr"] > 0 for trip in any_pair.json())
    assert past.status_code == 422


def test_future_date_outside_seed_window_gets_demo_departures(client):
    from app.timeutils import india_now

    beyond_horizon = (india_now().date() + timedelta(days=90)).isoformat()
    response = client.get("/trips", params={"origin": "Delhi", "destination": "Jaipur", "travel_date": beyond_horizon})
    assert response.status_code == 200
    assert response.json()


def test_priority_demo_routes_have_searchable_services_tomorrow(client):
    from app.timeutils import india_now

    tomorrow = (india_now().date() + timedelta(days=1)).isoformat()
    required = [("Delhi", "Chandigarh"), ("Chandigarh", "Delhi"),
                ("Jalandhar", "Delhi"), ("Delhi", "Jalandhar"),
                ("Ludhiana", "Delhi"), ("Delhi", "Jaipur"),
                ("Amritsar", "Delhi"), ("Jalandhar", "Manali"),
                ("Manali", "Jalandhar")]
    for origin, destination in required:
        response = client.get("/trips", params={
            "origin": origin, "destination": destination, "travel_date": tomorrow,
        })
        assert response.status_code == 200
        assert response.json(), f"No demo departures for {origin} to {destination} on {tomorrow}"


def test_unseeded_city_pair_gets_repeatable_database_demo_inventory(client):
    from app.timeutils import india_now

    tomorrow = (india_now().date() + timedelta(days=1)).isoformat()
    params = {"origin": "Jalandhar", "destination": "Gurugram", "travel_date": tomorrow}
    first = client.get("/trips", params=params)
    second = client.get("/trips", params=params)
    assert first.status_code == second.status_code == 200
    assert len(first.json()) >= 3
    assert [trip["id"] for trip in first.json()] == [trip["id"] for trip in second.json()]
    assert all(trip["fare_inr"] > 0 and trip["available_seats"] > 0 for trip in first.json())
    filtered = client.get("/trips", params={**params, "bus_type": "AC Semi-Sleeper"})
    assert filtered.status_code == 200
    assert filtered.json()[0]["bus_type"] == "AC Semi-Sleeper"


def test_every_active_city_pair_returns_future_demo_buses(client):
    from app.timeutils import india_now

    cities = [city["name"] for city in client.get("/cities").json()]
    tomorrow = (india_now().date() + timedelta(days=1)).isoformat()
    for origin in cities:
        for destination in cities:
            if origin == destination:
                continue
            response = client.get("/trips", params={
                "origin": origin, "destination": destination, "travel_date": tomorrow,
            })
            assert response.status_code == 200, f"Search failed for {origin} to {destination}"
            assert response.json(), f"No departures for {origin} to {destination}"


def test_multi_seat_booking_is_atomic_and_cancel_releases_each_seat(client):
    response = client.post("/bookings", json={
        "trip_id": 1, "seat_ids": [1, 2], "passenger_name": "Asha Singh",
        "passenger_email": "asha@example.com", "passenger_phone": "9876543210",
        "passengers": [
            {"name": "Asha Singh", "age": 31, "gender": "Female", "email": "asha@example.com", "phone": "9876543210"},
            {"name": "Ravi Singh", "age": 34, "gender": "Male", "email": "ravi@example.com", "phone": "9876543211"},
        ],
        "boarding_stop_id": 1, "drop_stop_id": 4,
    })
    assert response.status_code == 201
    booking = response.json()
    assert len(booking["seat_ids"]) == 2
    assert [passenger["name"] for passenger in booking["passengers"]] == ["Asha Singh", "Ravi Singh"]
    assert [passenger["age"] for passenger in booking["passengers"]] == [31, 34]
    assert booking["passengers"][0]["seat_number"] == booking["seat_numbers"][0]
    assert booking["total_fare_inr"] > 0
    assert len(client.get(f"/bookings/{booking['pnr']}").json()["seat_ids"]) == 2
    assert client.get(f"/bookings/{booking['pnr']}", params={"contact": "ravi@example.com"}).status_code == 200
    assert client.get(f"/bookings/{booking['pnr']}", params={"contact": "wrong@example.com"}).status_code == 404
    assert client.patch(f"/bookings/{booking['pnr']}/cancel").status_code == 200
    available = {seat["id"]: seat["available"] for seat in client.get("/trips/1/seats").json()}
    assert available[1] is True and available[2] is True


def test_admin_apis_require_configured_token(client, monkeypatch):
    monkeypatch.setenv("ROVANA_ADMIN_TOKEN", "test-admin-secret")
    assert client.get("/admin/overview").status_code == 401
    response = client.get("/admin/overview", headers={"X-Admin-Token": "test-admin-secret"})
    assert response.status_code == 200
    assert response.json()["trips"] >= 40


def test_admin_console_data_endpoints(client, monkeypatch):
    monkeypatch.setenv("ROVANA_ADMIN_TOKEN", "test-admin-secret")
    headers = {"X-Admin-Token": "test-admin-secret"}
    for endpoint in ("/admin/overview", "/admin/trips", "/admin/cities", "/admin/routes",
                     "/admin/operators", "/admin/buses", "/admin/bookings"):
        assert client.get(endpoint, headers=headers).status_code == 200


def test_admin_schedule_rejects_overlapping_bus_trip(client, monkeypatch):
    monkeypatch.setenv("ROVANA_ADMIN_TOKEN", "test-admin-secret")
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    response = client.post("/admin/trips", headers={"X-Admin-Token": "test-admin-secret"}, json={
        "route_id": 1, "bus_id": 1, "departure_at": f"{tomorrow}T07:00:00",
        "arrival_at": f"{tomorrow}T10:00:00", "fare_inr": 500,
    })
    assert response.status_code == 409


def test_demo_seed_is_idempotent(client):
    from sqlalchemy import select

    from app.database import SessionLocal
    from app.models import City, Operator, Route
    from app.seeding import seed_demo_data

    with SessionLocal() as db:
        city = db.scalar(select(City).where(City.name == "Ajmer"))
        route = db.scalar(select(Route).where(Route.origin == "Jaipur", Route.destination == "Ajmer"))
        operator = db.scalar(select(Operator).limit(1))
        city.active = False
        route.status = "INACTIVE"
        operator.active = False
        db.commit()
        inserted = seed_demo_data(db, days=2)
        assert not city.active and route.status == "INACTIVE" and not operator.active
    assert all(count == 0 for count in inserted.values())
