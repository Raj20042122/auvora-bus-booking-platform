import asyncio
import hmac
import os
import uuid
from contextlib import asynccontextmanager, suppress
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.accounts import router as account_router
from app.auth import SESSION_COOKIE, get_session_account, require_same_origin
from app.database import ensure_schema, get_db
from app.email_service import (
    booking_email_worker,
    enqueue_booking_email_job,
    is_gmail_api_configured,
)
from app.models import (
    Booking,
    Bus,
    City,
    Operator,
    Route,
    Seat,
    Stop,
    Trip,
)
from app.schemas import (
    BookingCreate,
    BookingResponse,
    CityCreate,
    CityResponse,
    RouteResponse,
    SeatResponse,
    TripSearchResponse,
)
from app.seeding import (
    DEMO_NOTICE,
    LEGACY_DEMO_OPERATORS,
    OPERATORS,
    demo_operator_index,
    seed_demo_data,
)
from app.timeutils import india_now

_email_wake_event: asyncio.Event | None = None
_email_loop: asyncio.AbstractEventLoop | None = None


def _notify_email_worker() -> None:
    if _email_wake_event is not None and _email_loop is not None:
        with suppress(RuntimeError):
            _email_loop.call_soon_threadsafe(_email_wake_event.set)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _email_wake_event, _email_loop
    ensure_schema()
    with next(get_db()) as db:
        seed_demo_data(db, days=int(os.getenv("ROVANA_SEED_DAYS", "60")))
    worker: asyncio.Task[None] | None = None
    if is_gmail_api_configured():
        _email_loop = asyncio.get_running_loop()
        _email_wake_event = asyncio.Event()
        worker = asyncio.create_task(booking_email_worker(_email_wake_event))
    try:
        yield
    finally:
        if worker:
            worker.cancel()
            with suppress(asyncio.CancelledError):
                await worker
        _email_wake_event = None
        _email_loop = None


app = FastAPI(
    title="AUVORA Bus Booking API",
    description="Trip and seat reservation service for AUVORA",
    version="1.0.0",
    lifespan=lifespan,
)
is_production = (
    os.getenv("APP_ENV", "development").strip().lower() == "production"
    or os.getenv("RENDER", "").strip().lower() in {"1", "true", "yes"}
)
allowed_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("APP_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
frontend_origin = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
if frontend_origin:
    allowed_origins.append(frontend_origin)
if not is_production:
    allowed_origins.extend(
        [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5174",
        ]
    )
allowed_origins = list(dict.fromkeys(allowed_origins))
if allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "app" / "static"
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="frontend-assets")
app.include_router(account_router)


def require_admin(x_admin_token: str | None = Header(default=None)):
    expected = os.getenv("ROVANA_ADMIN_TOKEN", "")
    if not expected:
        raise HTTPException(503, "Admin access is not configured. Set ROVANA_ADMIN_TOKEN on the backend.")
    if not x_admin_token or not hmac.compare_digest(x_admin_token, expected):
        raise HTTPException(401, "Valid X-Admin-Token header required")


@app.get("/admin/overview", dependencies=[Depends(require_admin)])
def admin_overview(db: Session = Depends(get_db)):
    return {"cities": db.scalar(select(func.count(City.id))) or 0,
            "routes": db.scalar(select(func.count(Route.id))) or 0,
            "operators": db.scalar(select(func.count(Operator.id))) or 0,
            "buses": db.scalar(select(func.count(Bus.id))) or 0,
            "trips": db.scalar(select(func.count(Trip.id))) or 0,
            "bookings": db.scalar(select(func.count(Booking.id)).where(Booking.status == "CONFIRMED")) or 0}


@app.get("/admin/routes", dependencies=[Depends(require_admin)])
def admin_list_routes(db: Session = Depends(get_db)):
    return db.scalars(select(Route).order_by(Route.origin, Route.destination)).all()


@app.post("/admin/cities", response_model=CityResponse, status_code=201, dependencies=[Depends(require_admin)])
def admin_create_city(data: CityCreate, db: Session = Depends(get_db)):
    if db.scalar(select(City.id).where(City.name.ilike(data.name.strip()))):
        raise HTTPException(409, "City already exists")
    city = City(name=data.name.strip(), state=data.state.strip(), active=True)
    db.add(city)
    db.commit()
    db.refresh(city)
    return city


@app.get("/admin/cities", dependencies=[Depends(require_admin)])
def admin_list_cities(db: Session = Depends(get_db)):
    return db.scalars(select(City).order_by(City.name)).all()


@app.delete("/admin/cities/{city_id}", dependencies=[Depends(require_admin)])
def admin_delete_city(city_id: int, db: Session = Depends(get_db)):
    city = db.get(City, city_id)
    if city is None:
        raise HTTPException(404, "City not found")
    referenced = db.scalar(select(Route.id).where((Route.origin_city_id == city_id) | (Route.destination_city_id == city_id)))
    if referenced:
        city.active = False
        db.commit()
        return {"status": "deactivated", "detail": "Routes reference this city, so it was safely deactivated."}
    db.delete(city)
    db.commit()
    return {"status": "deleted"}


@app.patch("/admin/cities/{city_id}", dependencies=[Depends(require_admin)])
def admin_update_city(city_id: int, values: dict[str, Any], db: Session = Depends(get_db)):
    city = db.get(City, city_id)
    if city is None:
        raise HTTPException(404, "City not found")
    if "name" in values:
        new_name = str(values["name"]).strip()
        duplicate = db.scalar(select(City.id).where(City.name.ilike(new_name), City.id != city_id))
        if len(new_name) < 2 or duplicate:
            raise HTTPException(409, "City name is invalid or already exists")
        city.name = new_name
        for route in db.scalars(select(Route).where((Route.origin_city_id == city_id) | (Route.destination_city_id == city_id))).all():
            if route.origin_city_id == city_id:
                route.origin = new_name
            if route.destination_city_id == city_id:
                route.destination = new_name
            route.name = f"{route.origin} to {route.destination}"
            stops = db.scalars(select(Stop).where(Stop.route_id == route.id).order_by(Stop.sequence)).all()
            if stops and route.origin_city_id == city_id:
                stops[0].name = f"{new_name} Bus Stand"
            if stops and route.destination_city_id == city_id:
                stops[-1].name = f"{new_name} Bus Stand"
            if db.scalar(select(Route.id).where(Route.origin == route.origin, Route.destination == route.destination, Route.id != route.id)):
                raise HTTPException(409, "Renaming this city would duplicate an existing route")
    if "state" in values:
        city.state = str(values["state"]).strip()
    if "active" in values:
        city.active = bool(values["active"])
    db.commit()
    return {"id": city.id, "name": city.name, "state": city.state, "active": city.active}


@app.post("/admin/routes", response_model=RouteResponse, status_code=201, dependencies=[Depends(require_admin)])
def admin_create_route(values: dict[str, Any], db: Session = Depends(get_db)):
    origin, destination = str(values.get("origin", "")).strip(), str(values.get("destination", "")).strip()
    if not origin or not destination or origin.casefold() == destination.casefold():
        raise HTTPException(422, "Choose two different supported cities")
    origin_city = db.scalar(select(City).where(City.name.ilike(origin), City.active.is_(True)))
    destination_city = db.scalar(select(City).where(City.name.ilike(destination), City.active.is_(True)))
    if origin_city is None or destination_city is None:
        raise HTTPException(422, "Both endpoints must be active supported cities")
    if db.scalar(select(Route.id).where(Route.origin.ilike(origin), Route.destination.ilike(destination))):
        raise HTTPException(409, "This route already exists")
    route = Route(name=f"{origin} to {destination}", origin=origin, destination=destination,
                  origin_city_id=origin_city.id, destination_city_id=destination_city.id,
                  distance_km=max(0, int(values.get("distance_km", 0))),
                  duration_minutes=max(0, int(values.get("duration_minutes", 0))), status="ACTIVE")
    db.add(route)
    db.flush()
    db.add_all([Stop(route_id=route.id, name=f"{origin} Bus Stand", sequence=1), Stop(route_id=route.id, name=f"{destination} Bus Stand", sequence=2)])
    db.commit()
    db.refresh(route)
    return route


@app.patch("/admin/routes/{route_id}", dependencies=[Depends(require_admin)])
def admin_update_route(route_id: int, values: dict[str, Any], db: Session = Depends(get_db)):
    route = db.get(Route, route_id)
    if route is None:
        raise HTTPException(404, "Route not found")
    if "origin" in values or "destination" in values:
        if db.scalar(select(Trip.id).where(Trip.route_id == route_id)):
            raise HTTPException(409, "Route endpoints are locked after trips have been scheduled")
        origin = str(values.get("origin", route.origin)).strip()
        destination = str(values.get("destination", route.destination)).strip()
        if origin.casefold() == destination.casefold():
            raise HTTPException(422, "Route endpoints must be different cities")
        origin_city = db.scalar(select(City).where(City.name.ilike(origin), City.active.is_(True)))
        destination_city = db.scalar(select(City).where(City.name.ilike(destination), City.active.is_(True)))
        if not origin_city or not destination_city:
            raise HTTPException(422, "Both route endpoints must be active cities")
        route.origin, route.destination = origin_city.name, destination_city.name
        route.origin_city_id, route.destination_city_id = origin_city.id, destination_city.id
        route.name = f"{route.origin} to {route.destination}"
        db.query(Stop).filter(Stop.route_id == route_id).delete()
        db.add_all([Stop(route_id=route.id, name=f"{route.origin} Bus Stand", sequence=1), Stop(route_id=route.id, name=f"{route.destination} Bus Stand", sequence=2)])
    for key in ("distance_km", "duration_minutes"):
        if key in values:
            setattr(route, key, max(0, int(values[key])))
    if "status" in values:
        if values["status"] not in {"ACTIVE", "INACTIVE"}:
            raise HTTPException(422, "Route status must be ACTIVE or INACTIVE")
        route.status = values["status"]
    db.commit()
    return {"id": route.id, "name": route.name, "origin": route.origin, "destination": route.destination,
            "distance_km": route.distance_km, "duration_minutes": route.duration_minutes, "status": route.status}


@app.delete("/admin/routes/{route_id}", dependencies=[Depends(require_admin)])
def admin_delete_route(route_id: int, db: Session = Depends(get_db)):
    route = db.get(Route, route_id)
    if route is None:
        raise HTTPException(404, "Route not found")
    if db.scalar(select(Trip.id).where(Trip.route_id == route_id)):
        route.status = "INACTIVE"
        db.commit()
        return {"status": "deactivated", "detail": "This route has trip history and was safely deactivated."}
    db.query(Stop).filter(Stop.route_id == route_id).delete()
    db.delete(route)
    db.commit()
    return {"status": "deleted"}


@app.get("/admin/operators", dependencies=[Depends(require_admin)])
def admin_list_operators(db: Session = Depends(get_db)):
    return db.scalars(select(Operator).order_by(Operator.name)).all()


@app.post("/admin/operators", status_code=201, dependencies=[Depends(require_admin)])
def admin_create_operator(values: dict[str, Any], db: Session = Depends(get_db)):
    name = str(values.get("name", "")).strip()
    if len(name) < 2:
        raise HTTPException(422, "Operator name is required")
    if db.scalar(select(Operator.id).where(Operator.name.ilike(name))):
        raise HTTPException(409, "Operator already exists")
    item = Operator(name=name, demo_label="Simulated demonstration inventory", active=True)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.patch("/admin/operators/{operator_id}", dependencies=[Depends(require_admin)])
def admin_update_operator(operator_id: int, values: dict[str, Any], db: Session = Depends(get_db)):
    item = db.get(Operator, operator_id)
    if item is None:
        raise HTTPException(404, "Operator not found")
    if "name" in values:
        item.name = str(values["name"]).strip()
    if "active" in values:
        item.active = bool(values["active"])
    db.commit()
    return {"id": item.id, "name": item.name, "active": item.active, "demo_label": item.demo_label}


@app.get("/admin/buses", dependencies=[Depends(require_admin)])
def admin_list_buses(db: Session = Depends(get_db)):
    rows = db.execute(select(Bus, Operator).join(Operator, Bus.operator_id == Operator.id).order_by(Bus.id)).all()
    return [{"id": bus.id, "operator_id": operator.id, "operator_name": operator.name,
             "registration": bus.registration, "bus_type": bus.bus_type, "total_seats": bus.total_seats,
             "seat_layout": bus.seat_layout, "amenities": bus.amenities, "ac_available": bus.ac_available,
             "sleeper_available": bus.sleeper_available, "active": bus.active} for bus, operator in rows]


@app.post("/admin/buses", status_code=201, dependencies=[Depends(require_admin)])
def admin_create_bus(values: dict[str, Any], db: Session = Depends(get_db)):
    operator = db.get(Operator, int(values.get("operator_id", 0)))
    if operator is None or not operator.active:
        raise HTTPException(422, "Choose an active operator")
    registration = str(values.get("registration", "")).strip()
    bus_type = str(values.get("bus_type", ""))
    allowed_types = {"AC Seater", "Non-AC Seater", "AC Sleeper", "AC Semi-Sleeper", "Volvo-style AC Seater"}
    if not registration or bus_type not in allowed_types:
        raise HTTPException(422, "A unique registration and supported bus type are required")
    total_seats = int(values.get("total_seats", 0))
    if not 8 <= total_seats <= 60:
        raise HTTPException(422, "Total seats must be between 8 and 60")
    if db.scalar(select(Bus.id).where(Bus.registration == registration)):
        raise HTTPException(409, "Bus registration already exists")
    sleeper = "Sleeper" in bus_type
    bus = Bus(operator_id=operator.id, registration=registration, bus_type=bus_type, total_seats=total_seats,
              seat_layout=values.get("seat_layout", {"rows": (total_seats + 3) // 4, "columns": 4}),
              amenities=values.get("amenities", []), ac_available="AC" in bus_type or "Volvo-style" in bus_type,
              sleeper_available=sleeper, active=True)
    db.add(bus)
    db.commit()
    db.refresh(bus)
    return {"id": bus.id, "registration": bus.registration, "bus_type": bus.bus_type, "total_seats": bus.total_seats, "active": bus.active}


@app.patch("/admin/buses/{bus_id}", dependencies=[Depends(require_admin)])
def admin_update_bus(bus_id: int, values: dict[str, Any], db: Session = Depends(get_db)):
    bus = db.get(Bus, bus_id)
    if bus is None:
        raise HTTPException(404, "Bus not found")
    if "total_seats" in values and db.scalar(select(Trip.id).where(Trip.bus_id == bus_id)):
        raise HTTPException(409, "Seat capacity is locked after trip inventory has been generated")
    for key in ("bus_type", "total_seats", "amenities", "active", "ac_available", "sleeper_available"):
        if key in values:
            setattr(bus, key, values[key])
    db.commit()
    return {"id": bus.id, "registration": bus.registration, "bus_type": bus.bus_type, "total_seats": bus.total_seats, "active": bus.active}


@app.get("/admin/trips", dependencies=[Depends(require_admin)])
def admin_list_trips(db: Session = Depends(get_db)):
    rows = db.execute(select(Trip, Route, Bus).join(Route, Trip.route_id == Route.id).outerjoin(Bus, Trip.bus_id == Bus.id).order_by(Trip.travel_date, Trip.departure_at)).all()
    return [{"id": trip.id, "route": f"{route.origin} to {route.destination}", "travel_date": trip.travel_date,
             "departure_at": trip.departure_at, "arrival_at": trip.arrival_at, "fare_inr": trip.fare_inr,
             "bus_type": trip.bus_type, "registration": bus.registration if bus else None, "active": trip.active}
            for trip, route, bus in rows]


@app.post("/admin/trips", status_code=201, dependencies=[Depends(require_admin)])
def admin_create_trip(values: dict[str, Any], db: Session = Depends(get_db)):
    route = db.get(Route, int(values.get("route_id", 0)))
    bus = db.get(Bus, int(values.get("bus_id", 0)))
    if route is None or route.status != "ACTIVE" or bus is None or not bus.active:
        raise HTTPException(422, "Choose an active route and bus")
    try:
        departure = datetime.fromisoformat(values["departure_at"])
        arrival = datetime.fromisoformat(values["arrival_at"])
        fare = int(values["fare_inr"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(422, "Departure, arrival and fare are required")
    if departure.tzinfo or arrival.tzinfo:
        raise HTTPException(422, "Schedule times must be local Indian time without a timezone suffix")
    now_local = india_now().replace(tzinfo=None)
    if departure < now_local or arrival <= departure or fare < 0:
        raise HTTPException(422, "Use a future departure, later arrival and non-negative fare")
    overlap = db.scalar(select(Trip.id).where(Trip.bus_id == bus.id, Trip.active.is_(True),
                           Trip.departure_at.is_not(None), Trip.arrival_at.is_not(None),
                           Trip.departure_at < arrival, Trip.arrival_at > departure))
    if overlap:
        raise HTTPException(409, "The bus already has an overlapping trip")
    operator = db.get(Operator, bus.operator_id)
    trip = Trip(route_id=route.id, bus_id=bus.id, bus_name=operator.name if operator else "Demo operator",
                travel_date=departure.date(), departure_at=departure, arrival_at=arrival, fare_inr=fare,
                bus_type=bus.bus_type, active=True)
    db.add(trip)
    try:
        db.flush()
        seats = []
        for index in range(bus.total_seats):
            row, col = index // 4 + 1, index % 4 + 1
            if bus.sleeper_available:
                number = f"{'L' if index < bus.total_seats // 2 else 'U'}{index % (bus.total_seats // 2) + 1}"
            else:
                number = f"{chr(65 + col - 1)}{row}"
            seats.append(Seat(trip_id=trip.id, seat_number=number, row_number=row, column_number=col,
                              seat_type="Sleeper" if bus.sleeper_available else "Seater",
                              deck="upper" if bus.sleeper_available and index >= bus.total_seats // 2 else "lower"))
        db.add_all(seats)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That bus already has a trip at this schedule time")
    return {"id": trip.id, "route_id": trip.route_id, "travel_date": trip.travel_date,
            "departure_at": trip.departure_at, "arrival_at": trip.arrival_at, "fare_inr": trip.fare_inr}


@app.patch("/admin/trips/{trip_id}", dependencies=[Depends(require_admin)])
def admin_update_trip(trip_id: int, values: dict[str, Any], db: Session = Depends(get_db)):
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(404, "Trip not found")
    if "fare_inr" in values:
        fare = int(values["fare_inr"])
        if fare < 0:
            raise HTTPException(422, "Fare cannot be negative")
        trip.fare_inr = fare
    if "active" in values:
        trip.active = bool(values["active"])
    for key in ("departure_at", "arrival_at"):
        if key in values:
            parsed = datetime.fromisoformat(values[key]) if values[key] else None
            if parsed and parsed.tzinfo:
                raise HTTPException(422, "Schedule times must be local Indian time")
            setattr(trip, key, parsed)
    if trip.departure_at:
        trip.travel_date = trip.departure_at.date()
    if trip.departure_at and trip.arrival_at and trip.arrival_at <= trip.departure_at:
        raise HTTPException(422, "Arrival must occur after departure")
    if trip.bus_id and trip.departure_at and trip.arrival_at:
        overlap = db.scalar(select(Trip.id).where(Trip.bus_id == trip.bus_id, Trip.id != trip.id,
                               Trip.active.is_(True), Trip.departure_at < trip.arrival_at,
                               Trip.arrival_at > trip.departure_at))
        if overlap:
            raise HTTPException(409, "The bus already has an overlapping trip")
    db.commit()
    return {"id": trip.id, "fare_inr": trip.fare_inr, "active": trip.active,
            "departure_at": trip.departure_at, "arrival_at": trip.arrival_at}


@app.delete("/admin/trips/{trip_id}", dependencies=[Depends(require_admin)])
def admin_deactivate_trip(trip_id: int, db: Session = Depends(get_db)):
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(404, "Trip not found")
    if db.scalar(select(Booking.id).where(Booking.trip_id == trip_id)):
        trip.active = False
        db.commit()
        return {"status": "deactivated", "detail": "Booked trip history is retained."}
    db.query(Seat).filter(Seat.trip_id == trip_id).delete()
    db.delete(trip)
    db.commit()
    return {"status": "deleted"}


@app.get("/admin/bookings", dependencies=[Depends(require_admin)])
def admin_list_bookings(db: Session = Depends(get_db)):
    return db.scalars(select(Booking).order_by(Booking.created_at.desc()).limit(500)).all()


@app.get("/")
def home(request: Request):
    if "text/html" not in request.headers.get("accept", ""):
        return {"message": "Welcome to AUVORA Bus Booking", "status": "running"}
    index = FRONTEND_DIST / "index.html"
    if not index.is_file():
        index = STATIC_DIR / "index.html"
    return FileResponse(index)


@app.get("/health")
def health():
    return {"status": "healthy"}


from sqlalchemy.exc import SQLAlchemyError


@app.get("/ready")
def readiness(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Database unavailable"
        )


@app.get("/operators/catalogue")
def operator_catalogue(db: Session = Depends(get_db)):
    """List the named operators used for simulated inventory."""
    rows = db.scalars(select(Operator).where(Operator.name.in_(OPERATORS))).all()
    by_name = {operator.name: operator for operator in rows}
    return [{"name": name, "notice": by_name[name].demo_label}
            for name in OPERATORS if name in by_name]


@app.get("/routes", response_model=list[RouteResponse])
def get_routes(db: Session = Depends(get_db)):
    return db.scalars(select(Route).where(Route.status == "ACTIVE").order_by(Route.id)).all()


@app.get("/cities", response_model=list[CityResponse])
def get_cities(db: Session = Depends(get_db)):
    return db.scalars(select(City).where(City.active.is_(True)).order_by(City.name)).all()


@app.get("/routes/{route_id}/stops")
def get_route_stops(route_id: int, db: Session = Depends(get_db)):
    route = db.get(Route, route_id)
    if not route:
        raise HTTPException(404, "Route not found")
    return db.scalars(
        select(Stop).where(Stop.route_id == route_id).order_by(Stop.sequence)
    ).all()


@app.get("/routes/{route_id}", response_model=RouteResponse)
def get_route(route_id: int, db: Session = Depends(get_db)):
    route = db.get(Route, route_id)
    if route is None:
        raise HTTPException(404, "Route not found")
    return route


def ensure_demo_search_inventory(
    db: Session,
    origin: str,
    destination: str,
    travel_date: date,
    bus_type: str | None = None,
) -> None:
    """Persist sample trips the first time a valid city pair/date is searched."""
    origin_city = db.scalar(select(City).where(City.name.ilike(origin), City.active.is_(True)))
    destination_city = db.scalar(select(City).where(City.name.ilike(destination), City.active.is_(True)))
    if not origin_city or not destination_city or origin_city.id == destination_city.id:
        return

    route = db.scalar(select(Route).where(
        Route.origin_city_id == origin_city.id,
        Route.destination_city_id == destination_city.id,
    ))
    if route is None:
        route = db.scalar(select(Route).where(
            Route.origin.ilike(origin_city.name),
            Route.destination.ilike(destination_city.name),
        ))
        if route is not None:
            route.origin_city_id = origin_city.id
            route.destination_city_id = destination_city.id
    if route is None:
        # These are planning estimates for demonstration services, generated
        # deterministically so every listed city pair can be searched.
        route_key = f"{min(origin_city.name, destination_city.name)}:{max(origin_city.name, destination_city.name)}"
        distance = 160 + sum(ord(char) for char in route_key) % 440
        duration = max(120, int(round((distance / 55 * 60) / 30) * 30))
        route = Route(
            name=f"{origin_city.name} to {destination_city.name}",
            origin=origin_city.name,
            destination=destination_city.name,
            origin_city_id=origin_city.id,
            destination_city_id=destination_city.id,
            distance_km=distance,
            duration_minutes=duration,
            status="ACTIVE",
        )
        db.add(route)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            route = db.scalar(select(Route).where(
                Route.origin_city_id == origin_city.id,
                Route.destination_city_id == destination_city.id,
            ))
            if route is None:
                route = db.scalar(select(Route).where(
                    Route.origin.ilike(origin_city.name),
                    Route.destination.ilike(destination_city.name),
                ))
            if route is None:
                return

    if route.status != "ACTIVE":
        return

    if not db.scalar(select(Stop.id).where(Stop.route_id == route.id).limit(1)):
        db.add_all([
            Stop(route_id=route.id, name=f"{route.origin} Bus Stand", sequence=1),
            Stop(route_id=route.id, name=f"{route.destination} Bus Stand", sequence=2),
        ])

    existing_query = select(Trip.bus_type).where(
        Trip.route_id == route.id,
        Trip.travel_date == travel_date,
        Trip.active.is_(True),
    )
    if bus_type:
        existing_query = existing_query.where(Trip.bus_type == bus_type)
    if travel_date == india_now().date():
        existing_query = existing_query.where(
            Trip.departure_at.is_(None) | (Trip.departure_at >= india_now().replace(tzinfo=None))
        )
    existing_types = set(db.scalars(existing_query).all())
    if bus_type:
        service_types = [bus_type] if bus_type not in existing_types else []
    else:
        service_types = [kind for kind in ("AC Seater", "Non-AC Seater", "AC Sleeper") if kind not in existing_types]
    if not service_types:
        db.commit()
        return

    # Only explicitly labelled demo operators may be used for generated services.
    operators = db.scalars(select(Operator).where(
        Operator.active.is_(True), Operator.name.in_(OPERATORS), Operator.demo_label == DEMO_NOTICE
    ).order_by(Operator.id)).all()
    if not operators:
        db.commit()
        return
    times = {
        "AC Seater": time(7, 0),
        "Non-AC Seater": time(14, 0),
        "AC Sleeper": time(21, 0),
        "AC Semi-Sleeper": time(10, 0),
        "Volvo-style AC Seater": time(17, 0),
    }
    factors = {"AC Seater": 1.0, "Non-AC Seater": 0.75, "AC Sleeper": 1.4,
               "AC Semi-Sleeper": 1.25, "Volvo-style AC Seater": 1.35}
    distance = route.distance_km or 250
    base_fare = max(200, int(round(distance * 1.5 / 10) * 10))
    departures: list[Trip] = []
    generated_seats: list[Seat] = []
    now = india_now().replace(tzinfo=None)
    for index, kind in enumerate(service_types):
        departure = datetime.combine(travel_date, times.get(kind, time(9 + index * 4)))
        if travel_date == now.date() and departure < now:
            continue
        kind_code = {"AC Seater": "ACS", "Non-AC Seater": "NAS", "AC Sleeper": "ACSLEEP",
                     "AC Semi-Sleeper": "ACSEMI", "Volvo-style AC Seater": "VOLVO"}[kind]
        registration = f"AUTO-{route.id:05d}-{kind_code}"
        operator_index = demo_operator_index(registration)
        operator = next((item for item in operators if item.name == OPERATORS[operator_index]), None) if operator_index is not None else None
        if operator is None:
            continue
        bus = db.scalar(select(Bus).where(Bus.registration == registration))
        if bus is not None and bus.operator_id not in {item.id for item in operators}:
            continue
        sleeper = "Sleeper" in kind
        if bus is None:
            amenities = ["USB charging"]
            if "Non-AC" not in kind:
                amenities.append("Air conditioning")
            if sleeper:
                amenities.append("Sleeper berth")
            count = 36 if sleeper else 40
            bus = Bus(
                operator_id=operator.id,
                registration=registration,
                bus_type=kind,
                total_seats=count,
                seat_layout={"rows": count // 4, "columns": 4,
                             "decks": ["lower", "upper"] if sleeper else ["lower"]},
                amenities=amenities,
                ac_available="Non-AC" not in kind,
                sleeper_available=sleeper,
                active=True,
            )
            db.add(bus)
            db.flush()
        trip = Trip(
            route_id=route.id,
            bus_name=next(item.name for item in operators if item.id == bus.operator_id),
            travel_date=travel_date,
            bus_id=bus.id,
            departure_at=departure,
            arrival_at=departure + timedelta(minutes=route.duration_minutes),
            fare_inr=max(100, int(round(base_fare * factors.get(kind, 1.0) / 10) * 10)),
            bus_type=kind,
            active=True,
        )
        departures.append(trip)
    if not departures:
        db.commit()
        return

    try:
        db.add_all(departures)
        db.flush()
        bus_by_id = {bus.id: bus for bus in db.scalars(select(Bus).where(Bus.id.in_([trip.bus_id for trip in departures]))).all()}
        for trip in departures:
            sleeper = "Sleeper" in trip.bus_type
            count = bus_by_id[trip.bus_id].total_seats
            for seat_index in range(count):
                number = (f"{'L' if seat_index < count // 2 else 'U'}{seat_index % (count // 2) + 1}"
                          if sleeper else f"{chr(65 + seat_index % 4)}{seat_index // 4 + 1}")
                generated_seats.append(Seat(
                    trip_id=trip.id,
                    seat_number=number,
                    row_number=seat_index // 4 + 1,
                    column_number=seat_index % 4 + 1,
                    seat_type="Sleeper" if sleeper else "Seater",
                    deck="upper" if sleeper and seat_index >= count // 2 else "lower",
                ))
        db.add_all(generated_seats)
        db.commit()
    except IntegrityError:
        db.rollback()


@app.get("/trips", response_model=list[TripSearchResponse])
def get_trips(
    route_id: int | None = None,
    travel_date: date | None = None,
    origin: str | None = None,
    destination: str | None = None,
    bus_type: str | None = None,
    response: Response = None,
    db: Session = Depends(get_db)
):
    today = india_now().date()
    if travel_date and travel_date < today:
        raise HTTPException(422, "Travel date must be today or a future date")
    if origin and destination and origin.casefold() == destination.casefold():
        raise HTTPException(422, "Origin and destination must be different cities")
    if origin and not db.scalar(select(City.id).where(City.name.ilike(origin), City.active.is_(True))):
        raise HTTPException(422, "Unsupported origin city")
    if destination and not db.scalar(select(City.id).where(City.name.ilike(destination), City.active.is_(True))):
        raise HTTPException(422, "Unsupported destination city")
    supported_bus_types = {"AC Seater", "Non-AC Seater", "AC Sleeper", "AC Semi-Sleeper", "Volvo-style AC Seater"}
    if bus_type and bus_type not in supported_bus_types:
        raise HTTPException(422, "Unsupported bus type")
    if route_id is not None and not db.get(Route, route_id):
        raise HTTPException(422, "Unsupported route")
    if travel_date is not None:
        selected_route = db.get(Route, route_id) if route_id is not None else None
        search_origin = selected_route.origin if selected_route else origin
        search_destination = selected_route.destination if selected_route else destination
        if search_origin and search_destination:
            ensure_demo_search_inventory(db, search_origin, search_destination, travel_date, bus_type)
    query = select(Trip, Route, Bus, Operator).join(Route, Trip.route_id == Route.id).outerjoin(Bus, Trip.bus_id == Bus.id).outerjoin(Operator, Bus.operator_id == Operator.id)
    query = query.where(Trip.active.is_(True), Route.status == "ACTIVE")
    query = query.where((Bus.id.is_(None)) | ((Bus.active.is_(True)) & (Operator.active.is_(True))))
    # Legacy demo trips without a bus remain available to existing bookings,
    # but should not appear as new operator services in search.
    query = query.where(~(Bus.id.is_(None) & Trip.bus_name.in_(LEGACY_DEMO_OPERATORS)))
    if route_id is not None:
        query = query.where(Trip.route_id == route_id)

    if travel_date is not None:
        query = query.where(Trip.travel_date == travel_date)
        if travel_date == today:
            query = query.where((Trip.departure_at.is_(None)) | (Trip.departure_at >= india_now().replace(tzinfo=None)))
    if origin is not None:
        query = query.where(Route.origin.ilike(origin))
    if destination is not None:
        query = query.where(Route.destination.ilike(destination))
    if bus_type is not None:
        query = query.where(Trip.bus_type == bus_type)
    rows = db.execute(query.order_by(Trip.departure_at, Trip.id)).all()
    if response is not None:
        response.headers["X-Total-Results"] = str(len(rows))
        response.headers["X-Search-Message"] = "No scheduled services match this route and date." if not rows else f"{len(rows)} scheduled services found."
    trip_ids = [row[0].id for row in rows]
    seat_counts = dict(db.execute(select(Seat.trip_id, func.count(Seat.id)).where(Seat.trip_id.in_(trip_ids)).group_by(Seat.trip_id)).all()) if trip_ids else {}
    booked_counts = dict(db.execute(select(Booking.trip_id, func.count(Booking.id)).where(Booking.trip_id.in_(trip_ids), Booking.status == "CONFIRMED").group_by(Booking.trip_id)).all()) if trip_ids else {}
    return [
        {"id": trip.id, "route_id": route.id, "bus_name": trip.bus_name, "travel_date": trip.travel_date,
         "departure_at": trip.departure_at, "arrival_at": trip.arrival_at, "fare_inr": trip.fare_inr,
         "bus_type": trip.bus_type, "operator_name": operator.name if operator else trip.bus_name,
         "demo_label": operator.demo_label if operator else "Simulated demonstration inventory",
         "registration": bus.registration if bus else f"DEMO-{trip.id:06d}", "total_seats": seat_counts.get(trip.id, 0),
         "available_seats": max(0, seat_counts.get(trip.id, 0) - booked_counts.get(trip.id, 0)),
         "distance_km": route.distance_km, "duration_minutes": route.duration_minutes,
         "amenities": bus.amenities if bus else (["USB charging", "Sleeper berth"] if "Sleeper" in trip.bus_type else ["Air conditioning", "USB charging"] if "AC" in trip.bus_type or "Volvo" in trip.bus_type else ["USB charging"]), "active": trip.active}
        for trip, route, bus, operator in rows
    ]


@app.get(
    "/trips/{trip_id}/seats",
    response_model=list[SeatResponse]
)
def get_seats(
    trip_id: int,
    db: Session = Depends(get_db)
):
    trip = db.get(Trip, trip_id)

    if not trip:
        raise HTTPException(404, "Trip not found")
    seats = db.scalars(
        select(Seat).where(Seat.trip_id == trip_id)
    ).all()

    booked_ids = set(
        db.scalars(
            select(Booking.seat_id).where(
                Booking.trip_id == trip_id,
                Booking.status == "CONFIRMED"
            )
        ).all()
    )

    return [
        {
            "id": seat.id,
            "seat_number": seat.seat_number,
            "available": seat.id not in booked_ids,
            "row_number": seat.row_number,
            "column_number": seat.column_number,
            "seat_type": seat.seat_type,
            "deck": seat.deck,
        }
        for seat in seats
    ]


@app.get("/trips/{trip_id}", response_model=TripSearchResponse)
def get_trip(trip_id: int, db: Session = Depends(get_db)):
    row = db.execute(select(Trip, Route, Bus, Operator).join(Route, Trip.route_id == Route.id).outerjoin(Bus, Trip.bus_id == Bus.id).outerjoin(Operator, Bus.operator_id == Operator.id).where(Trip.id == trip_id)).first()
    if row is None:
        raise HTTPException(404, "Trip not found")
    trip, route, bus, operator = row
    total = db.scalar(select(func.count(Seat.id)).where(Seat.trip_id == trip.id)) or 0
    booked = db.scalar(select(func.count(Booking.id)).where(Booking.trip_id == trip.id, Booking.status == "CONFIRMED")) or 0
    return {"id": trip.id, "route_id": route.id, "bus_name": trip.bus_name, "travel_date": trip.travel_date,
            "departure_at": trip.departure_at, "arrival_at": trip.arrival_at, "fare_inr": trip.fare_inr,
            "bus_type": trip.bus_type, "operator_name": operator.name if operator else trip.bus_name,
            "demo_label": operator.demo_label if operator else "Simulated demonstration inventory", "registration": bus.registration if bus else f"DEMO-{trip.id:06d}",
            "total_seats": total, "available_seats": max(0, total - booked), "distance_km": route.distance_km,
            "duration_minutes": route.duration_minutes, "amenities": bus.amenities if bus else (["USB charging", "Sleeper berth"] if "Sleeper" in trip.bus_type else ["Air conditioning", "USB charging"] if "AC" in trip.bus_type or "Volvo" in trip.bus_type else ["USB charging"]), "active": trip.active}


@app.post(
    "/bookings",
    response_model=BookingResponse,
    status_code=201
)
def create_booking(
    data: BookingCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    passenger_account = get_session_account(db, request.cookies.get(SESSION_COOKIE))
    if passenger_account:
        require_same_origin(request)
    trip = db.get(Trip, data.trip_id)

    if not trip or not trip.active:
        raise HTTPException(404, "Trip not found")

    current_date = india_now().date()
    current_time = india_now().replace(tzinfo=None)
    if trip.travel_date < current_date or (trip.travel_date == current_date and trip.departure_at and trip.departure_at < current_time):
        raise HTTPException(400, "Travel date has passed")
    if (route := db.get(Route, trip.route_id)) is not None and route.status != "ACTIVE":
        raise HTTPException(400, "This route is no longer active")
    if trip.bus_id:
        bus = db.get(Bus, trip.bus_id)
        operator = db.get(Operator, bus.operator_id) if bus else None
        if not bus or not bus.active or not operator or not operator.active:
            raise HTTPException(400, "This bus service is no longer active")

    seat_by_id = {seat.id: seat for seat in db.scalars(select(Seat).where(Seat.trip_id == trip.id, Seat.id.in_(data.seat_ids))).all()}
    selected_seats = [seat_by_id[seat_id] for seat_id in data.seat_ids if seat_id in seat_by_id]
    if len(selected_seats) != len(data.seat_ids):
        raise HTTPException(400, "One or more selected seats do not belong to this trip")

    boarding = db.get(Stop, data.boarding_stop_id)
    dropping = db.get(Stop, data.drop_stop_id)

    if (
        not boarding
        or not dropping
        or boarding.route_id != trip.route_id
        or dropping.route_id != trip.route_id
    ):
        raise HTTPException(400, "Invalid boarding or drop stop")

    if boarding.sequence >= dropping.sequence:
        raise HTTPException(
            400,
            "Boarding stop must come before drop stop"
        )

    pnr = "BUS-" + uuid.uuid4().hex[:10].upper()
    passenger_details = data.passengers or [
        {"name": data.passenger_name, "email": data.passenger_email,
         "phone": data.passenger_phone, "age": None, "gender": None}
        for _ in selected_seats
    ]
    bookings = [Booking(
        pnr=pnr, trip_id=trip.id, seat_id=seat.id,
        passenger_name=passenger.name if hasattr(passenger, "name") else passenger["name"],
        passenger_email=passenger.email if hasattr(passenger, "email") else passenger["email"],
        passenger_phone=passenger.phone if hasattr(passenger, "phone") else passenger["phone"],
        passenger_age=passenger.age if hasattr(passenger, "age") else passenger["age"],
        passenger_gender=passenger.gender if hasattr(passenger, "gender") else passenger["gender"],
        passenger_account_id=passenger_account.id if passenger_account else None,
        boarding_stop_id=boarding.id, drop_stop_id=dropping.id, status="CONFIRMED"
    ) for seat, passenger in zip(selected_seats, passenger_details, strict=True)]
    db.add_all(bookings)

    try:
        db.commit()
        db.refresh(bookings[0])
        if all(row.status == "CONFIRMED" for row in bookings):
            job_session_factory = sessionmaker(
                autocommit=False,
                autoflush=False,
                bind=db.get_bind(),
            )
            if enqueue_booking_email_job(
                pnr=bookings[0].pnr,
                recipient_email=bookings[0].passenger_email,
                session_factory=job_session_factory,
            ):
                _notify_email_worker()
        return booking_response(db, bookings[0])

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Seat already booked for this trip"
        )


@app.get(
    "/bookings/{pnr}",
    response_model=BookingResponse
)
def get_booking(
    pnr: str,
    request: Request,
    contact: str | None = Query(None, min_length=5, max_length=150),
    db: Session = Depends(get_db)
):
    booking = db.scalar(
        select(Booking).where(Booking.pnr == pnr)
    )

    if not booking:
        raise HTTPException(404, "Booking not found")

    passenger_account = get_session_account(db, request.cookies.get(SESSION_COOKIE)) if request else None
    if booking.passenger_account_id is not None:
        if not passenger_account or passenger_account.id != booking.passenger_account_id:
            raise HTTPException(404, "Booking not found")
    elif not contact:
        raise HTTPException(404, "Booking not found for that reference and contact")
    if contact and booking.passenger_account_id is None:
        passengers = db.scalars(select(Booking).where(Booking.pnr == pnr)).all()
        lookup = contact.strip().casefold()
        if not any(lookup in {row.passenger_email.casefold(), row.passenger_phone.casefold()} for row in passengers):
            raise HTTPException(404, "Booking not found for that reference and contact")

    return booking_response(db, booking)


def booking_response(db: Session, booking: Booking):
    rows = db.scalars(select(Booking).where(Booking.pnr == booking.pnr).order_by(Booking.id)).all()
    seat_ids = [row.seat_id for row in rows]
    seat_number_by_id = dict(db.execute(select(Seat.id, Seat.seat_number).where(Seat.id.in_(seat_ids))).all())
    seat_numbers = [seat_number_by_id[row.seat_id] for row in rows]
    trip = db.get(Trip, booking.trip_id)
    return {
        "id": booking.id, "pnr": booking.pnr, "trip_id": booking.trip_id,
        "seat_id": booking.seat_id, "seat_ids": seat_ids, "seat_numbers": list(seat_numbers),
        "passenger_name": booking.passenger_name, "passenger_email": booking.passenger_email,
        "passenger_phone": booking.passenger_phone, "boarding_stop_id": booking.boarding_stop_id,
        "drop_stop_id": booking.drop_stop_id, "status": booking.status,
        "passengers": [{"seat_id": row.seat_id, "seat_number": seat_number_by_id[row.seat_id],
                        "name": row.passenger_name, "age": row.passenger_age,
                        "gender": row.passenger_gender, "email": row.passenger_email,
                        "phone": row.passenger_phone}
                       for row in rows],
        "total_fare_inr": (trip.fare_inr * len(seat_ids)) if trip and trip.fare_inr > 0 else None,
    }


@app.patch(
    "/bookings/{pnr}/cancel",
    response_model=BookingResponse
)
def cancel_booking(
    pnr: str,
    request: Request,
    contact: str | None = Query(None, min_length=5, max_length=150),
    db: Session = Depends(get_db)
):
    require_same_origin(request)
    booking = db.scalar(
        select(Booking).where(Booking.pnr == pnr)
    )

    if not booking:
        raise HTTPException(404, "Booking not found")

    passenger_account = get_session_account(db, request.cookies.get(SESSION_COOKIE)) if request else None
    if booking.passenger_account_id is not None:
        if not passenger_account or passenger_account.id != booking.passenger_account_id:
            raise HTTPException(404, "Booking not found")
    else:
        if not contact:
            raise HTTPException(404, "Booking not found for that reference and contact")
        passengers = db.scalars(select(Booking).where(Booking.pnr == pnr)).all()
        lookup = contact.strip().casefold()
        if not any(lookup in {row.passenger_email.casefold(), row.passenger_phone.casefold()} for row in passengers):
            raise HTTPException(404, "Booking not found for that reference and contact")

    if booking.status == "CANCELLED":
        raise HTTPException(400, "Booking already cancelled")
    trip = db.get(Trip, booking.trip_id)
    current_now = india_now()
    if trip and (trip.travel_date < current_now.date() or
                 (trip.travel_date == current_now.date() and trip.departure_at and
                  trip.departure_at < current_now.replace(tzinfo=None))):
        raise HTTPException(400, "Bookings for past trips can no longer be cancelled")

    for row in db.scalars(select(Booking).where(Booking.pnr == pnr)).all():
        row.status = "CANCELLED"
    db.commit()
    db.refresh(booking)
    return booking_response(db, booking)


@app.get("/{full_path:path}", include_in_schema=False)
def frontend_routes(full_path: str, request: Request):
    if "text/html" not in request.headers.get("accept", ""):
        raise HTTPException(404, "Not found")

    index = FRONTEND_DIST / "index.html"
    if not index.is_file():
        index = STATIC_DIR / "index.html"

    candidate = (FRONTEND_DIST / full_path).resolve()
    if FRONTEND_DIST.resolve() in candidate.parents and candidate.is_file():
        return FileResponse(candidate)
    return FileResponse(index)
