from datetime import date

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Bus, Operator, Route, Trip
from app.seeding import (
    DEMO_NOTICE,
    LEGACY_DEMO_NOTICE,
    OPERATORS,
    REFERENCE_NOTICE,
    prepare_demo_operators,
    seed_demo_data,
)


def test_existing_demo_fleet_is_migrated_once():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        legacy = Operator(name="Bluecrest Intercity", demo_label=LEGACY_DEMO_NOTICE)
        reference = Operator(name=OPERATORS[0], demo_label=REFERENCE_NOTICE, active=False)
        unrelated = Operator(name="Independent operator", demo_label="Other inventory")
        route = Route(name="Delhi to Jaipur", origin="Delhi", destination="Jaipur")
        db.add_all([legacy, reference, unrelated, route])
        db.flush()
        bus = Bus(operator_id=legacy.id, registration="DEMO-001", bus_type="AC Seater",
                  total_seats=40, seat_layout={}, amenities=[])
        other = Bus(operator_id=unrelated.id, registration="OTHER-001", bus_type="AC Seater",
                    total_seats=40, seat_layout={}, amenities=[])
        db.add_all([bus, other])
        db.flush()
        trip = Trip(route_id=route.id, bus_id=bus.id, bus_name=legacy.name, travel_date=date(2030, 1, 1))
        db.add(trip)
        db.commit()
        ids = (bus.id, trip.id, other.id, unrelated.id)
        counts = {"operators": 0}
        prepare_demo_operators(db, counts)
        db.commit()
        prepare_demo_operators(db, counts)
        db.commit()
        assert len(db.scalars(select(Operator).where(Operator.name.in_(OPERATORS))).all()) == 6
        assert db.get(Bus, ids[0]).operator_id == reference.id
        assert db.get(Trip, ids[1]).bus_id == ids[0]
        assert db.get(Trip, ids[1]).bus_name == OPERATORS[0]
        assert db.get(Bus, ids[2]).operator_id == ids[3]
        assert reference.demo_label == DEMO_NOTICE
        assert counts["operators"] == 5
    engine.dispose()


def test_demo_seed_repeats_without_duplicate_inventory():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        seed_demo_data(db, days=1)
        counts = seed_demo_data(db, days=1)
        assert counts["operators"] == counts["buses"] == counts["trips"] == counts["seats"] == 0
        operators = db.scalars(select(Operator).where(Operator.name.in_(OPERATORS))).all()
        assert len(operators) == 6
        for operator in operators:
            assert db.scalar(select(Bus.id).where(Bus.operator_id == operator.id).limit(1))
        assert db.scalar(select(Trip.id).join(Bus, Trip.bus_id == Bus.id).limit(1))
    engine.dispose()
