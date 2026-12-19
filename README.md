# AUVORA Bus Booking Platform

Full-stack Indian intercity bus booking demonstration built with React, TypeScript, FastAPI, SQLAlchemy and SQLite/PostgreSQL.

## Demonstration inventory

- 18 Indian cities and 64 directed routes, including Delhi–Jalandhar, Delhi–Ludhiana and Jalandhar–Manali corridors in both directions.
- Five fictional demo operators and 29 demo buses across seater, semi-sleeper and sleeper types, with daily departures on the requested search corridors.
- Any other distinct pair among the 18 listed cities gets persistent simulated bus, trip, stop, fare and seat records when first searched for a future date.
- 60 days of scheduled trips with approximate journey durations, arrival times and per-seat INR sample fares.
- Real database-backed seat layouts and availability. Up to six seats can be booked atomically under one PNR, with passenger name, age, gender, email and phone saved per seat; cancellation releases all seats in that booking.
- Token-protected admin API and `/admin` console for reviewing bookings and managing the demo network, fleet, schedules and fares.

**All operators, buses, schedules and fares are simulated demo inventory.** Distances and journey times are approximate planning estimates; fares are not live quotes or guaranteed prices. AUVORA is not affiliated with real transport operators. The admin console is for demonstration and does not replace a production identity system or payment service.

## Local run

The default local database is `busbooking.db` (SQLite), so a database server is not required.

Start the backend from the repository root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

The backend upgrades the existing schema and idempotently fills missing data on startup. To seed or extend the 60-day schedule explicitly, run:

```powershell
.\.venv\Scripts\python.exe seed_data.py
```

Then open another terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies API requests to `http://127.0.0.1:8000`. To use PostgreSQL, configure `DATABASE_URL` before starting the backend.

For the admin console, set a long random token in the backend environment before starting the app, then visit `/admin` and enter that token. In PowerShell:

```powershell
$env:ROVANA_ADMIN_TOKEN = "replace-with-a-long-random-value"
```

The backend checks it on every admin request using `X-Admin-Token`. For Docker Compose, put the token in the local `.env` file; it is passed only to the backend container.

## Main API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/cities` | Active cities |
| GET | `/routes` | Active route directions and estimates |
| GET | `/routes/{route_id}/stops` | Ordered stops |
| GET | `/trips?origin=Delhi&destination=Jaipur&travel_date=YYYY-MM-DD` | Search schedules and live inventory counts; optional `bus_type` filter |
| GET | `/trips/{trip_id}` | Schedule, operator, bus and fare details |
| GET | `/trips/{trip_id}/seats` | Seat layout and current availability |
| POST | `/bookings` | Create a single or multi-seat PNR reservation |
| GET | `/bookings/{pnr}?contact=email-or-phone` | Verify contact and retrieve all seats and passengers in a reservation |
| PATCH | `/bookings/{pnr}/cancel` | Cancel a PNR and release its seats |
| `/admin/*` | `X-Admin-Token` required | Manage cities, routes, operators, buses, schedules, fares and bookings |

See [FRONTEND_API_MAPPING.md](FRONTEND_API_MAPPING.md) for request and response details.

## Checks

```powershell
cd frontend
npm.cmd run typecheck
npm.cmd run build
cd ..
.\.venv\Scripts\python.exe -m ruff check app tests seed_data.py
.\.venv\Scripts\python.exe -m pytest -q
```

## Docker

```powershell
docker compose up -d --build
```

Open [http://localhost:8000](http://localhost:8000). The React production build and API are served from the same FastAPI origin. Existing deployment and database notes are in [RUNBOOK.md](RUNBOOK.md) and [ARCHITECTURE.md](ARCHITECTURE.md).
