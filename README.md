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

## Passenger accounts

Passengers can create an account with a name, email, mobile number and password (10–128 characters), or use Google OpenID Connect. Passwords are stored as PBKDF2-SHA256 hashes. The backend issues a 14-day, server-revocable HttpOnly, SameSite=Lax session cookie. Authenticated customers can update their profile, manage saved passengers, view and cancel eligible bookings, and link older guest bookings using the PNR plus the booking email or phone. Existing guest bookings stay unassigned until their owner claims them. Authentication rate limits are held in process memory; use a shared limiter if running multiple API workers.

### Google Sign-In setup

1. In Google Cloud Console, create or select a project, configure the OAuth consent screen, and create an OAuth 2.0 **Web application** client.
2. Add the browser URL to **Authorized JavaScript origins**: `http://127.0.0.1:5173` for local Vite, or your production website origin (for example, `https://tickets.example.com`). Add `http://localhost:5173` too if you use that address locally.
3. Add the backend callback to **Authorized redirect URIs**: `http://127.0.0.1:8000/auth/google/callback` locally, or `https://tickets.example.com/auth/google/callback` in production. The URI must exactly match `GOOGLE_REDIRECT_URI`.
4. Set the OAuth client ID and secret only in the backend environment. For local development, set:

```text
GOOGLE_CLIENT_ID=<Web client ID>
GOOGLE_CLIENT_SECRET=<Web client secret>
GOOGLE_REDIRECT_URI=http://127.0.0.1:8000/auth/google/callback
FRONTEND_URL=http://127.0.0.1:5173
APP_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
COOKIE_SECURE=false
```

For production, set `FRONTEND_URL` and `APP_ALLOWED_ORIGINS` to the website origin, use the HTTPS callback URI, and set `COOKIE_SECURE=true`. When using Docker Compose, add the values to the local `.env` file; Compose passes them to the API container. Never commit the real secret. Google Sign-In redirects gracefully to the sign-in page until credentials are configured.

The callback uses one-time state, nonce, and PKCE. The backend exchanges the authorization code and validates Google's RS256 signature, issuer, audience, expiry, nonce, and verified email before creating or linking an account. A Google verified email may link to an existing password account; an unverified email is rejected. Google-linked accounts without a mobile number are prompted to add one to their profile before booking.

### Account API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | Create an account or start a password session |
| GET | `/auth/me` | Read the current signed-in account |
| POST | `/auth/logout` | Revoke the current session |
| GET | `/auth/google/start` | Begin Google authorization-code sign-in |
| GET | `/auth/google/callback` | Validate and finish the Google sign-in |
| GET/PATCH | `/account/profile` | View or update the profile (email is read-only) |
| GET/POST/PATCH/DELETE | `/account/passengers` | Manage account-owned saved passengers |
| GET | `/account/bookings?status=all\|upcoming\|completed\|cancelled` | View private booking history |
| GET | `/account/bookings/{pnr}` | View an account-owned booking |
| POST | `/account/bookings/claim` | Claim a guest PNR using its booking email or phone |
| PATCH | `/account/bookings/{pnr}/cancel` | Cancel an eligible account-owned reservation |

Database initialization adds account tables and a nullable account reference to the existing bookings table. The reference uses `ON DELETE SET NULL`; historic bookings are preserved. Legacy guest bookings are not assigned automatically.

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
| GET | `/bookings/{pnr}?contact=email-or-phone` | Verify guest contact or retrieve a booking from its owner session |
| PATCH | `/bookings/{pnr}/cancel?contact=email-or-phone` | Verify guest contact or cancel from the owner session |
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

## Render API and PostgreSQL deployment

Deploy the backend as a Render Web Service and create a Render Managed PostgreSQL database in the same region. Set the service's `DATABASE_URL` to the database's **Internal Database URL**. Runtime URLs beginning with `postgres://` or `postgresql://` are normalized to SQLAlchemy's installed `psycopg` 3 driver. Production refuses to start with a missing URL or a SQLite URL instead of silently opening `busbooking.db`.

Set these backend environment variables in the Render service dashboard:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Render PostgreSQL **Internal Database URL** (secret; use Render's database connection reference) |
| `APP_ENV` | `production` |
| `FRONTEND_URL` | Exact deployed Vercel origin, such as `https://<your-project>.vercel.app` |
| `APP_ALLOWED_ORIGINS` | Exact Vercel origin(s), comma-separated if using multiple domains |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAMESITE` | `none` for the cross-site Vercel frontend and Render API; requires `COOKIE_SECURE=true` |
| `ROVANA_ADMIN_TOKEN` | Optional; set a strong random secret if the admin console is enabled |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | Optional callback, `https://<render-service-host>/auth/google/callback` |

Render supplies `PORT`; do not hardcode it in the service settings. For a Python runtime, use this Start Command:

```sh
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

The Docker image uses the same host and reads `${PORT}` (falling back to `8000` for local Compose). Configure Render's Health Check Path as `/health`. `/health` returns only a generic status and does not include database details; `/ready` checks database connectivity and responds with a generic `503` when the database is unavailable.

### Database setup and migration

On startup, `ensure_schema()` creates missing tables and applies the project's existing additive schema upgrades to the configured database. This project does not currently use Alembic. The deployment does **not** copy, import, delete, or overwrite `busbooking.db`; configure a new Render PostgreSQL database explicitly. Back up any existing PostgreSQL database and rehearse upgrades against a staging database before deploying schema changes. Review duplicate confirmed trip-seat rows before upgrading: PostgreSQL will reject creation of the required active-seat uniqueness index rather than discard or alter bookings.

The existing demo seeder creates simulated route, bus, trip, and seat inventory. It does not create passenger accounts or bookings. It does not import the local SQLite database. If migrating real records from SQLite is needed later, plan and verify a separate explicit data migration; SQLite and PostgreSQL files are not interchangeable.

In Vercel, set the production environment variable `VITE_API_BASE_URL` to `https://auvora-bus-booking-platform.onrender.com` (no trailing slash). The tracked `frontend/.env.production` contains this non-secret default for production builds; the Vercel environment variable can override it. Keep the value in `frontend/.env.example` empty for local development so Vite continues to proxy API requests to `http://127.0.0.1:8000`.

Set Render's `FRONTEND_URL` and `APP_ALLOWED_ORIGINS` to the exact Vercel production origin (for example, `https://<your-project>.vercel.app`). The API enables credentialed CORS for these exact configured origins and, in development only, `localhost`/`127.0.0.1` on ports 5173 and 5174. No wildcard origins are used. Session cookies are `HttpOnly`, `Secure`, and `SameSite=None` for this cross-site setup. If using a custom domain on the same site as the API, review cookie policy for that domain pairing.
# Ticket email setup

Ticket confirmation jobs are saved with newly confirmed bookings. The API
process sends due jobs in the background and records provider acceptance;
temporary failures are retried. Provider acceptance does not guarantee inbox
delivery. Failed or expired jobs require manual review.

To enable delivery on Render, verify a sending domain in Resend, then set:

```text
RESEND_API_KEY=<your Resend API key>
TICKET_EMAIL_FROM=AUVORA <tickets@your-verified-domain>
FRONTEND_URL=https://your-frontend.vercel.app
```

The frontend URL supplies the public email logo. Restart the backend after
changing environment variables. Without the first two variables, jobs remain
queued and no email is sent. Create a new test booking with an email address
you control, then check the Resend dashboard and the attached PDF. Existing
confirmed bookings are not automatically re-emailed.

My Bookings provides **Download PDF ticket** for a saved booking.
