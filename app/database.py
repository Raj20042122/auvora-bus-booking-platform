import os

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def normalize_database_url(database_url: str) -> URL:
    """Normalize Render's PostgreSQL URLs to the installed psycopg 3 driver."""
    url = make_url(database_url)
    if url.drivername in {"postgres", "postgresql", "postgresql+psycopg2"}:
        return url.set(drivername="postgresql+psycopg")
    return url


APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
IS_RENDER = os.getenv("RENDER", "").strip().lower() in {"1", "true", "yes"}
DATABASE_URL_VALUE = os.getenv("DATABASE_URL", "").strip()

if not DATABASE_URL_VALUE:
    if APP_ENV == "production" or IS_RENDER:
        raise RuntimeError("DATABASE_URL must be configured for production. Set it to the Render PostgreSQL connection string.")
    DATABASE_URL_VALUE = "sqlite:///./busbooking.db"

DATABASE_URL = normalize_database_url(DATABASE_URL_VALUE)
if (APP_ENV == "production" or IS_RENDER) and DATABASE_URL.get_backend_name() != "postgresql":
    raise RuntimeError("Production requires PostgreSQL. Configure DATABASE_URL with the Render PostgreSQL connection string.")

connect_args = {}

if DATABASE_URL.get_backend_name() == "sqlite":
    connect_args = {"check_same_thread": False}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


def ensure_schema():
    """Create new tables and add demo-platform columns to existing databases."""
    from app.models import Base  # Register model metadata before create_all.

    Base.metadata.create_all(bind=engine)
    additions = {
        "routes": {
            "origin_city_id": "INTEGER REFERENCES cities(id)",
            "destination_city_id": "INTEGER REFERENCES cities(id)",
            "distance_km": "INTEGER NOT NULL DEFAULT 0",
            "duration_minutes": "INTEGER NOT NULL DEFAULT 0",
            "status": "VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'",
        },
        "trips": {
            "bus_id": "INTEGER REFERENCES buses(id)",
            "departure_at": "DATETIME",
            "arrival_at": "DATETIME",
            "fare_inr": "INTEGER NOT NULL DEFAULT 0",
            "bus_type": "VARCHAR(40) NOT NULL DEFAULT 'AC Seater'",
            "active": "BOOLEAN NOT NULL DEFAULT 1",
        },
        "seats": {
            "row_number": "INTEGER NOT NULL DEFAULT 0",
            "column_number": "INTEGER NOT NULL DEFAULT 0",
            "seat_type": "VARCHAR(30) NOT NULL DEFAULT 'Seater'",
            "deck": "VARCHAR(20) NOT NULL DEFAULT 'lower'",
        },
        "bookings": {
            "passenger_age": "INTEGER",
            "passenger_gender": "VARCHAR(20)",
            "passenger_account_id": "INTEGER REFERENCES passenger_accounts(id) ON DELETE SET NULL",
        },
        "ticket_email_jobs": {
            "failed_at": "DATETIME",
            "recipient_email": "VARCHAR(150)",
        },
    }
    inspector = inspect(engine)
    if engine.dialect.name == "sqlite" and "bookings" in inspector.get_table_names():
        with engine.connect() as connection:
            unique_indexes = connection.exec_driver_sql("PRAGMA index_list('bookings')").all()
            pnr_is_unique = False
            for index in unique_indexes:
                if index[2]:
                    columns = connection.exec_driver_sql(f"PRAGMA index_info('{index[1]}')").all()
                    pnr_is_unique |= [column[2] for column in columns] == ["pnr"]
        if pnr_is_unique:
            # Existing one-seat schema used a unique PNR per row. Rebuild this
            # one table to support a shared reference across a multi-seat order.
            with engine.connect() as connection:
                connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
                connection.commit()
                connection.exec_driver_sql("""
                    CREATE TABLE bookings_new (
                        id INTEGER NOT NULL PRIMARY KEY,
                        pnr VARCHAR(30) NOT NULL,
                        trip_id INTEGER NOT NULL REFERENCES trips(id),
                        seat_id INTEGER NOT NULL REFERENCES seats(id),
                        passenger_name VARCHAR(100) NOT NULL,
                        passenger_email VARCHAR(150) NOT NULL,
                        passenger_phone VARCHAR(15) NOT NULL,
                        boarding_stop_id INTEGER NOT NULL REFERENCES stops(id),
                        drop_stop_id INTEGER NOT NULL REFERENCES stops(id),
                        status VARCHAR(20) NOT NULL,
                        created_at DATETIME NOT NULL
                    )
                """)
                connection.exec_driver_sql("INSERT INTO bookings_new SELECT id, pnr, trip_id, seat_id, passenger_name, passenger_email, passenger_phone, boarding_stop_id, drop_stop_id, status, created_at FROM bookings")
                connection.exec_driver_sql("DROP TABLE bookings")
                connection.exec_driver_sql("ALTER TABLE bookings_new RENAME TO bookings")
                connection.exec_driver_sql("CREATE INDEX ix_bookings_pnr ON bookings (pnr)")
                connection.exec_driver_sql("CREATE UNIQUE INDEX uq_active_trip_seat ON bookings (trip_id, seat_id) WHERE status = 'CONFIRMED'")
                connection.commit()
                connection.exec_driver_sql("PRAGMA foreign_keys=ON")
                connection.commit()
    elif engine.dialect.name == "postgresql" and "bookings" in inspector.get_table_names():
        with engine.begin() as connection:
            for constraint in inspect(connection).get_unique_constraints("bookings"):
                if constraint["column_names"] == ["pnr"]:
                    connection.execute(text(f'ALTER TABLE bookings DROP CONSTRAINT "{constraint["name"]}"'))
    with engine.begin() as connection:
        for table, columns in additions.items():
            existing = {column["name"] for column in inspect(connection).get_columns(table)}
            for column, definition in columns.items():
                if column not in existing:
                    if engine.dialect.name == "postgresql":
                        definition = definition.replace("DATETIME", "TIMESTAMP").replace("DEFAULT 1", "DEFAULT TRUE")
                    connection.execute(text(f'ALTER TABLE "{table}" ADD COLUMN "{column}" {definition}'))
        # Creating the index after adding columns also upgrades legacy SQLite files.
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_trips_route_date_active ON trips (route_id, travel_date, active)"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ux_trip_bus_schedule ON trips (bus_id, travel_date, departure_at)"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_demo_route_departure ON trips (route_id, travel_date, departure_at) WHERE bus_id IS NULL AND departure_at IS NOT NULL"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_route_direction ON routes (origin, destination)"))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_bookings_pnr ON bookings (pnr)"))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_bookings_passenger_account_id ON bookings (passenger_account_id)"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_active_trip_seat ON bookings (trip_id, seat_id) WHERE status = 'CONFIRMED'"))
