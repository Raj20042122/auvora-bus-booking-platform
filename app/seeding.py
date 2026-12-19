"""Idempotent simulated inventory for the AUVORA demonstration platform."""
import re
from datetime import datetime, time, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.database import Base, engine
from app.models import Bus, City, Operator, Route, Seat, Stop, Trip
from app.timeutils import india_now

CITIES = {
    "Delhi": "Delhi", "Gurugram": "Haryana", "Noida": "Uttar Pradesh",
    "Chandigarh": "Chandigarh", "Amritsar": "Punjab", "Jalandhar": "Punjab",
    "Ludhiana": "Punjab", "Pathankot": "Punjab", "Shimla": "Himachal Pradesh",
    "Manali": "Himachal Pradesh", "Jaipur": "Rajasthan", "Ajmer": "Rajasthan",
    "Dehradun": "Uttarakhand", "Haridwar": "Uttarakhand", "Rishikesh": "Uttarakhand",
    "Agra": "Uttar Pradesh", "Lucknow": "Uttar Pradesh", "Jammu": "Jammu and Kashmir",
}

# Planning estimates only. Road distance, traffic and travel time vary by service.
ROUTE_ESTIMATES = {
    ("Delhi", "Chandigarh"): (245, 300, 799),
    ("Delhi", "Jaipur"): (280, 330, 350),
    ("Delhi", "Dehradun"): (250, 360, 350),
    ("Delhi", "Amritsar"): (450, 480, 749),
    ("Delhi", "Jalandhar"): (370, 360, 500),
    ("Delhi", "Ludhiana"): (310, 300, 450),
    ("Jalandhar", "Manali"): (440, 540, 800),
    ("Delhi", "Lucknow"): (550, 600, 600),
    ("Delhi", "Haridwar"): (220, 300, 300),
    ("Delhi", "Manali"): (530, 780, 900),
    ("Delhi", "Shimla"): (350, 540, 650),
    ("Delhi", "Agra"): (230, 240, 350),
    ("Delhi", "Rishikesh"): (240, 330, 350),
    ("Delhi", "Jammu"): (590, 660, 900),
    ("Chandigarh", "Amritsar"): (230, 240, 299),
    ("Chandigarh", "Jaipur"): (500, 540, 646),
    ("Chandigarh", "Dehradun"): (175, 240, 261),
    ("Chandigarh", "Jalandhar"): (150, 150, 210),
    ("Chandigarh", "Ludhiana"): (105, 120, 180),
    ("Chandigarh", "Shimla"): (115, 210, 250),
    ("Amritsar", "Jammu"): (215, 300, 279),
    ("Amritsar", "Pathankot"): (115, 150, 180),
    ("Jaipur", "Agra"): (240, 270, 250),
    ("Agra", "Lucknow"): (335, 300, 350),
    ("Dehradun", "Haridwar"): (55, 90, 150),
    ("Dehradun", "Rishikesh"): (45, 75, 150),
    ("Manali", "Chandigarh"): (310, 510, 550),
    ("Jalandhar", "Ludhiana"): (60, 75, 150),
    ("Delhi", "Gurugram"): (32, 60, 100),
    ("Gurugram", "Jaipur"): (235, 270, 350),
    ("Lucknow", "Agra"): (335, 300, 350),
    ("Jaipur", "Ajmer"): (135, 150, 200),
    ("Delhi", "Noida"): (25, 60, 100),
}
PAIRS = list(ROUTE_ESTIMATES)
DIRECTIONS = list(dict.fromkeys(direction for pair in PAIRS for direction in (pair, pair[::-1])))
OPERATORS = ("IntrCity SmartBus", "FlixBus", "zingbus plus", "Indo Canadian Express",
             "Indo Canadian Transport Co", "NueGo")
LEGACY_DEMO_OPERATORS = ("Auvora Demo Transit", "Rovana Demo Transit", "Northern Star Coach",
                         "Hillline Mobility", "Royal Route Demo", "Bluecrest Intercity")
LEGACY_DEMO_NOTICE = "Simulated demonstration inventory; not affiliated with real-world operators."
REFERENCE_NOTICE = "Reference only; no verified AUVORA services or affiliation."
DEMO_NOTICE = "DEMO DATA: simulated service; no operator affiliation or verified schedule."


def demo_operator_index(registration: str) -> int | None:
    """Map only our synthetic fleet identifiers to illustrative operator names."""
    match = re.fullmatch(r"(DEMO|SEARCH)-(\d{3})", registration)
    if match:
        number = int(match.group(2))
        if number < 1 or number > (20 if match.group(1) == "DEMO" else 9):
            return None
        return (number - 1 + (2 if match.group(1) == "SEARCH" else 0)) % len(OPERATORS)
    match = re.fullmatch(r"AUTO-\d{5,}-(ACS|NAS|ACSLEEP|ACSEMI|VOLVO)", registration)
    if match:
        # The example fleet is assigned by vehicle category, never by route.
        return {"ACS": 0, "NAS": 1, "ACSLEEP": 2, "ACSEMI": 3, "VOLVO": 4}[match.group(1)]
    return None


def prepare_demo_operators(db: Session, counts: dict[str, int]) -> list[Operator]:
    """Adopt reference entries for simulated inventory and migrate only legacy demo buses."""
    existing = {operator.name.casefold(): operator for operator in db.scalars(select(Operator)).all()}
    operators = []
    for name in OPERATORS:
        operator = existing.get(name.casefold())
        if operator is None:
            operator = Operator(name=name, demo_label=DEMO_NOTICE, active=True)
            db.add(operator)
            counts["operators"] += 1
        elif operator.demo_label in (REFERENCE_NOTICE, DEMO_NOTICE):
            operator.demo_label = DEMO_NOTICE
            operator.active = True
        else:
            raise RuntimeError(f"Operator {name} already exists outside the demo catalogue; review before seeding.")
        operators.append(operator)
    db.flush()

    legacy = {operator.id for operator in existing.values()
              if operator.name in LEGACY_DEMO_OPERATORS and operator.demo_label == LEGACY_DEMO_NOTICE}
    for bus in db.scalars(select(Bus).where(Bus.operator_id.in_(legacy))).all():
        index = demo_operator_index(bus.registration)
        if index is None:
            continue
        operator = operators[index]
        bus.operator_id = operator.id
        # Keep trip IDs, seats and bookings intact; only update the demo label.
        db.execute(update(Trip).where(
            Trip.bus_id == bus.id, Trip.bus_name.in_(LEGACY_DEMO_OPERATORS)
        ).values(bus_name=operator.name))
    db.flush()
    for operator_id in legacy:
        if not db.scalar(select(Bus.id).where(Bus.operator_id == operator_id).limit(1)):
            existing_operator = db.get(Operator, operator_id)
            if existing_operator:
                existing_operator.active = False
    return operators
BUS_TYPES = ["AC Seater"] * 4 + ["Non-AC Seater"] * 4 + ["AC Sleeper"] * 4 + ["AC Semi-Sleeper"] * 4 + ["Volvo-style AC Seater"] * 4
POPULAR = [("Delhi", "Chandigarh"), ("Delhi", "Jaipur"), ("Chandigarh", "Amritsar"), ("Chandigarh", "Delhi")]
SEARCH_ROUTES = [("Delhi", "Chandigarh"), ("Chandigarh", "Delhi"), ("Jalandhar", "Delhi"),
                 ("Delhi", "Jalandhar"), ("Ludhiana", "Delhi"), ("Delhi", "Jaipur"),
                 ("Amritsar", "Delhi"), ("Jalandhar", "Manali"), ("Manali", "Jalandhar")]


def round_fare(amount: float) -> int:
    value = int(amount) if amount.is_integer() else int(round(amount / 10) * 10)
    return max(100, value)


def seed_demo_data(db: Session, days: int = 60) -> dict[str, int]:
    """Add missing master data and future trips without modifying existing bookings."""
    counts = {"cities": 0, "routes": 0, "operators": 0, "buses": 0, "trips": 0, "seats": 0}
    cities: dict[str, City] = {}
    for name, state in CITIES.items():
        city = db.scalar(select(City).where(City.name == name))
        if city is None:
            city = City(name=name, state=state)
            db.add(city)
            counts["cities"] += 1
        cities[name] = city
    db.flush()

    routes: dict[tuple[str, str], Route] = {}
    for origin, destination in DIRECTIONS:
        route = db.scalar(select(Route).where(Route.origin == origin, Route.destination == destination))
        if route is None:
            # Estimates are stored against the listed direction; reverse directions share estimates.
            estimate = ROUTE_ESTIMATES.get((origin, destination)) or ROUTE_ESTIMATES[(destination, origin)]
            distance, duration, _fare = estimate
            route = Route(name=f"{origin} to {destination}", origin=origin, destination=destination,
                          origin_city_id=cities[origin].id, destination_city_id=cities[destination].id,
                          distance_km=distance, duration_minutes=duration, status="ACTIVE")
            db.add(route)
            counts["routes"] += 1
        else:
            estimate = ROUTE_ESTIMATES.get((origin, destination)) or ROUTE_ESTIMATES[(destination, origin)]
            route.name = f"{origin} to {destination}"
            route.origin_city_id = route.origin_city_id or cities[origin].id
            route.destination_city_id = route.destination_city_id or cities[destination].id
            route.distance_km = route.distance_km or estimate[0]
            route.duration_minutes = route.duration_minutes or estimate[1]
        routes[(origin, destination)] = route
    db.flush()

    for (origin, destination), route in routes.items():
        stops = db.scalars(select(Stop).where(Stop.route_id == route.id).order_by(Stop.sequence)).all()
        if not stops:
            names = ["Delhi ISBT", "Panipat", "Ambala", "Chandigarh"] if (origin, destination) == ("Delhi", "Chandigarh") else [f"{origin} Bus Stand", f"{destination} Bus Stand"]
            db.add_all([Stop(route_id=route.id, name=name, sequence=index + 1) for index, name in enumerate(names)])
    db.flush()

    operators = prepare_demo_operators(db, counts)

    buses: list[Bus] = []
    for index, bus_type in enumerate(BUS_TYPES):
        registration = f"DEMO-{index + 1:03d}"
        bus = db.scalar(select(Bus).where(Bus.registration == registration))
        sleeper = "Sleeper" in bus_type
        seat_count = 36 if sleeper else 40
        if bus is None:
            amenities = ["Reading light", "USB charging"]
            if "AC" in bus_type or "Volvo-style" in bus_type:
                amenities.append("Air conditioning")
            if sleeper:
                amenities.append("Sleeper berth")
            bus = Bus(operator_id=operators[index % len(operators)].id, registration=registration, bus_type=bus_type,
                      total_seats=seat_count, seat_layout={"rows": seat_count // 4, "columns": 4, "decks": ["lower", "upper"] if sleeper else ["lower"]},
                      amenities=amenities, ac_available="AC" in bus_type or "Volvo-style" in bus_type,
                      sleeper_available=sleeper, active=True)
            db.add(bus)
            counts["buses"] += 1
        buses.append(bus)
    db.flush()

    # Dedicated daily services ensure the advertised search corridors are
    # available on any date in the booking window, even as other routes rotate.
    search_bus_types = ["AC Semi-Sleeper", "AC Sleeper", "Non-AC Seater", "AC Sleeper",
                        "Non-AC Seater", "Volvo-style AC Seater", "AC Semi-Sleeper",
                        "AC Sleeper", "Volvo-style AC Seater"]
    for index, bus_type in enumerate(search_bus_types):
        registration = f"SEARCH-{index + 1:03d}"
        bus = db.scalar(select(Bus).where(Bus.registration == registration))
        if bus is None:
            sleeper = "Sleeper" in bus_type
            amenities = ["Reading light", "USB charging"]
            if "AC" in bus_type or "Volvo-style" in bus_type:
                amenities.append("Air conditioning")
            if sleeper:
                amenities.append("Sleeper berth")
            bus = Bus(operator_id=operators[(index + 2) % len(operators)].id,
                      registration=registration, bus_type=bus_type, total_seats=36 if sleeper else 40,
                      seat_layout={"rows": (36 if sleeper else 40) // 4, "columns": 4,
                                   "decks": ["lower", "upper"] if sleeper else ["lower"]},
                      amenities=amenities, ac_available="Non-AC" not in bus_type,
                      sleeper_available=sleeper, active=True)
            db.add(bus)
            counts["buses"] += 1
        buses.append(bus)
    db.flush()

    db.commit()
    start = india_now().date() + timedelta(days=1)
    all_routes = list(routes)
    rotating_routes = [pair for pair in all_routes if pair not in POPULAR]
    seen_trips = set(db.execute(select(Trip.bus_id, Trip.travel_date, Trip.departure_at).where(Trip.bus_id.is_not(None))).all())
    category_factor = {"Non-AC Seater": 0.75, "AC Seater": 1.0, "AC Semi-Sleeper": 1.25, "AC Sleeper": 1.4, "Volvo-style AC Seater": 1.35}
    demo_operators = {operator.id: operator for operator in operators}

    for day_offset in range(days):
        service_date = start + timedelta(days=day_offset)
        for bus_index, bus in enumerate(buses):
            if bus.operator_id not in demo_operators:
                continue
            if bus_index >= 20:
                pair = SEARCH_ROUTES[bus_index - 20]
            elif bus_index < 8:
                pair = POPULAR[bus_index // 2]
            else:
                pair = rotating_routes[((day_offset * 12) + (bus_index - 8)) % len(rotating_routes)]
            route = routes[pair]
            minutes = 5 * 60 + (bus_index * 45)
            if bus_index >= 20:
                minutes = 8 * 60 + (bus_index - 20) * 30
            elif bus_index < 8:
                minutes = (6 * 60, 17 * 60)[bus_index % 2]
            departure = datetime.combine(service_date, time(hour=minutes // 60, minute=minutes % 60))
            trip_key = (bus.id, service_date, departure)
            if trip_key in seen_trips:
                continue
            duration = route.duration_minutes or 180
            arrival = departure + timedelta(minutes=duration)
            base = ROUTE_ESTIMATES.get(pair) or ROUTE_ESTIMATES[(pair[1], pair[0])]
            fare = round_fare(base[2] * category_factor[bus.bus_type])
            operator = demo_operators[bus.operator_id]
            trip = Trip(route_id=route.id, bus_id=bus.id, bus_name=operator.name, travel_date=service_date,
                        departure_at=departure, arrival_at=arrival, fare_inr=fare, bus_type=bus.bus_type, active=True)
            db.add(trip)
            db.flush()
            sleeper = bus.sleeper_available
            seat_rows = []
            for seat_index in range(bus.total_seats):
                row = seat_index // 4 + 1
                col = seat_index % 4 + 1
                number = (f"{'L' if seat_index < bus.total_seats // 2 else 'U'}{seat_index % (bus.total_seats // 2) + 1}" if sleeper else f"{chr(65 + seat_index % 4)}{seat_index // 4 + 1}")
                seat_rows.append(Seat(trip_id=trip.id, seat_number=number, row_number=row, column_number=col,
                                      seat_type="Sleeper" if sleeper else "Seater", deck="upper" if sleeper and seat_index >= bus.total_seats // 2 else "lower"))
            db.add_all(seat_rows)
            counts["trips"] += 1
            counts["seats"] += len(seat_rows)
            seen_trips.add(trip_key)
        db.commit()
    return counts


def seed_database(days: int = 60) -> dict[str, int]:
    """Standalone command entry point, safe to run repeatedly."""
    Base.metadata.create_all(bind=engine)
    from app.database import ensure_schema
    ensure_schema()
    from app.database import SessionLocal
    with SessionLocal() as db:
        return seed_demo_data(db, days=days)
