<div align="center">

# AUVORA — Intercity Bus Booking Platform

**A production-style full-stack bus reservation platform engineered with FastAPI, React, TypeScript, and PostgreSQL — featuring concurrency-safe seat booking, Google OIDC auth, branded PDF e-tickets, a retryable Gmail API email queue, Docker Compose, Nginx, and GitHub Actions CI.**

[![Live Demo](https://img.shields.io/badge/Live_App-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://auvora-bus-booking-platform.vercel.app/)
[![API](https://img.shields.io/badge/API-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://auvora-bus-booking-platform.onrender.com/health)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.12-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React_18-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://react.dev)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-SQLAlchemy_2-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Docker](https://img.shields.io/badge/Docker-CI/CD-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com)

[Live App](https://auvora-bus-booking-platform.vercel.app/) · [Architecture](#-architecture) · [Engineering Highlights](#-engineering-highlights) · [API Reference](#-api-reference) · [Local Setup](#-local-setup) · [Deployment](#-deployment)

</div>

---

## Overview

**AUVORA** models the real engineering challenges behind an online travel reservation system rather than a simple CRUD demo. Passengers can search intercity routes across 18 Indian cities, browse real database-backed seat layouts, book up to 6 seats atomically under one PNR, manage saved passengers, receive a branded A4 PDF e-ticket by email, and cancel reservations to release seats immediately.

> **Demo Inventory Notice:** All operators, buses, schedules, and INR fares are **simulated demo inventory** (18 cities, 64 directed routes, 5 fictional operators, 29 buses, 60-day rolling schedule). Distances and durations are planning estimates; no real payments are processed and AUVORA is not affiliated with real transport operators.

---

## Engineering Highlights

| Challenge | Solution Implemented |
|---|---|
| **Preventing double bookings under race conditions** | Enforced at the database layer with a **partial unique index** (`uq_active_trip_seat` on `(trip_id, seat_id) WHERE status = 'CONFIRMED'`) in both PostgreSQL and SQLite. Concurrent requests catch `IntegrityError` and roll back cleanly—never corrupting seat inventory. Verified with `concurrency_check.py`. |
| **Reliable ticket emails without blocking bookings** | Built a **persistent database-backed email queue** (`ticket_email_jobs`) drained by a background asyncio worker over the **Gmail API (OAuth 2.0 HTTPS)**. Uses atomic lease locking (`locked_at`), exponential backoff (`30s → 120s → 300s → 900s`, max 5 attempts), token caching/401 refresh, and secret-redacted logging. Booking succeeds even if email delivery fails transiently. |
| **Branded PDF e-ticket generation** | Generates single-page A4 branded e-tickets dynamically in memory with **ReportLab** (`app/pdf_ticket.py`), safely sanitizing PNR filenames and attaching them to confirmation MIME emails. |
| **Secure passenger authentication** | Supports PBKDF2-SHA256 email/password auth and **Google OpenID Connect** with one-time `state`, `nonce`, and **PKCE**. Validates Google `RS256` signature, issuer, audience, expiry, and verified email. Issues 14-day server-revocable `HttpOnly` session cookies (`SameSite=None; Secure` for cross-site Vercel ↔ Render deployments). |
| **Guest & account workflows** | Guests can book and look up/cancel via PNR + contact verification; signed-in users can claim older guest bookings into their account history and manage saved passengers. |
| **Automated quality & container CI** | **GitHub Actions** pipeline runs Ruff linting, **27 automated Pytest tests** (with JUnit XML report artifact), TypeScript `tsc --noEmit`, Vite production build, and builds a versioned Docker image artifact. |
| **Production-hardened containerization** | Multi-stage `Dockerfile` (`node:22-alpine` → `python:3.12-slim`) running as a **non-root `appuser`**, with built-in container `HEALTHCHECK`, `/health` (liveness) and `/ready` (DB readiness) endpoints, plus strict CORS and production startup guard against accidentally falling back to SQLite. |

---

## Architecture

### Hosted Demo Topology (Vercel + Render)
```mermaid
flowchart LR
    User["User Browser"] -->|HTTPS| Vercel["Vercel Frontend (React 18 + TS + Vite)"]
    Vercel -->|Credentialed REST + HttpOnly Cookie| Render["Render Web Service (FastAPI + Uvicorn)"]
    Render -->|psycopg 3| PG[("Render Managed PostgreSQL")]
    Render -->|Async Queue Worker + OAuth 2.0 HTTPS| Gmail["Gmail API (PDF E-Ticket)"]
    Render -->|OIDC + PKCE| Google["Google Identity"]
```

### Containerized Self-Hosted Topology (Docker Compose + AWS EC2 + Nginx)
```mermaid
flowchart LR
    User["User Browser"] -->|HTTP :80| Nginx["Nginx Reverse Proxy (AWS EC2 Ubuntu)"]
    Nginx -->|:8000| API["FastAPI + React Static Bundle (Docker, non-root)"]
    API -->|:5432 private bridge network| DB[("PostgreSQL 16 (Persistent Volume)")]
```

For deeper infrastructure and operations docs, see [`ARCHITECTURE.md`](ARCHITECTURE.md), [`RUNBOOK.md`](RUNBOOK.md), and [`FRONTEND_API_MAPPING.md`](FRONTEND_API_MAPPING.md).

---

## Key Features

### Passenger Experience
- **Route search & discovery:** 18 Indian cities and 64 directed routes (including Delhi–Jalandhar, Delhi–Ludhiana, and Jalandhar–Manali corridors), with bus-type filters (`Seater`, `Semi-Sleeper`, `Sleeper`) and dynamic on-demand trip generation for any city pair on future dates.
- **Interactive seat selection:** Live database-backed seat layouts; book **up to 6 seats** per transaction under a single PNR with per-seat passenger details (name, age, gender, email, phone).
- **Booking confirmation & management:** Instant PNR confirmation view, guest lookup/cancellation with contact verification, and branded PDF e-ticket email delivery.
- **Passenger accounts:** Sign up, sign in with password or Google OIDC, edit profile, manage saved passengers, filter booking history (`all` / `upcoming` / `completed` / `cancelled`), and claim historic guest PNRs.

### Admin Console (`/admin`)
- Protected by `X-Admin-Token` (`ROVANA_ADMIN_TOKEN`) using server-side verification.
- Manage **cities, routes, operators, buses, trips, schedules, fares**, and review all bookings from one dashboard.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript 5.7, Vite 6, Tailwind CSS, React Router 7, React Hook Form, Zod, Axios, Lucide React |
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic Settings, SQLAlchemy 2, `psycopg` 3, `httpx`, ReportLab |
| **Database** | PostgreSQL 16 (production / Docker), SQLite (zero-config local dev) |
| **Auth & Integrations** | PBKDF2-SHA256, `HttpOnly` revocable sessions, Google OIDC (PKCE + `RS256`), Gmail API (OAuth 2.0 HTTPS) |
| **DevOps & Quality** | Docker (multi-stage, non-root), Docker Compose, Nginx, GitHub Actions CI, Pytest (27 tests), Ruff, AWS EC2, Render, Vercel |

---

## API Reference

### Health & Public Discovery
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Generic liveness check (no database details exposed) |
| `GET` | `/ready` | Database readiness probe (`503` if DB unavailable) |
| `GET` | `/cities` | List active cities |
| `GET` | `/routes` / `/routes/{route_id}/stops` | Active routes, distance/duration estimates, and ordered stops |
| `GET` | `/operators/catalogue` | Demo operator catalogue |
| `GET` | `/trips?origin=&destination=&travel_date=` | Search schedules with live seat counts (optional `bus_type`) |
| `GET` | `/trips/{trip_id}` / `/trips/{trip_id}/seats` | Trip details, fare, seat layout, and real-time availability |

### Bookings & Guest Lookup
| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/bookings` | Atomically create a 1–6 seat PNR reservation & enqueue PDF e-ticket |
| `GET` | `/bookings/{pnr}?contact=` | Fetch booking via guest contact verification or owner session |
| `PATCH` | `/bookings/{pnr}/cancel?contact=` | Cancel reservation and release all seats atomically |

### Auth & Passenger Account
| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/auth/register`, `/auth/login`, `/auth/logout` | Register, create session cookie, or revoke session |
| `GET` | `/auth/me` | Get current authenticated passenger |
| `GET` | `/auth/google/start`, `/auth/google/callback` | Google OIDC authorization-code flow with PKCE |
| `GET` / `PATCH` | `/account/profile` | View or update profile (email is read-only) |
| `GET` / `POST` / `PATCH` / `DELETE` | `/account/passengers` | CRUD for saved passenger profiles |
| `GET` | `/account/bookings?status=` | Private booking history (`all`, `upcoming`, `completed`, `cancelled`) |
| `GET` | `/account/bookings/{pnr}` | Account-owned booking details |
| `POST` | `/account/bookings/claim` | Link an existing guest PNR to the signed-in account |
| `PATCH` | `/account/bookings/{pnr}/cancel` | Cancel an eligible account-owned reservation |

### Admin (`/admin/*`)
Requires `X-Admin-Token` header matching `ROVANA_ADMIN_TOKEN`: overview metrics plus CRUD endpoints for `/admin/cities`, `/admin/routes`, `/admin/operators`, `/admin/buses`, `/admin/trips`, and `/admin/bookings`.

---

## Automated Tests & CI Pipeline

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on every push and PR to `main`/`master`:

1. **Backend Quality & Tests:** `ruff check app` + `pytest -v --junitxml=test-results.xml` (uploads JUnit artifact).
2. **Frontend Check & Build:** `npm ci` → `npm run typecheck` → `npm run build` on Node 22.
3. **Docker Build:** Builds `bus-booking-api:<sha>` and uploads the versioned image artifact.

**27 automated tests** across 3 suites:
- `tests/test_schemas.py` — Passenger/booking validation, seat limits (max 6), duplicate-seat rejection, email normalization, gender checks.
- `tests/test_demo_operators.py` — Idempotent demo seeding and fleet migration safety.
- `tests/test_email_service.py` — Gmail API OAuth config, token caching & single 401 refresh, secret redaction, ReportLab PDF generation & attachment, atomic claim/duplicate prevention, exponential retry backoff, permanent failure handling, and booking resilience when email fails.

---

## Project Structure

```text
auvora-bus-booking-platform/
├── .github/workflows/ci.yml       # Ruff, Pytest, TS typecheck, Vite build & Docker image CI
├── app/
│   ├── main.py                    # FastAPI routes, CORS, lifecycle & email worker startup
│   ├── models.py                  # SQLAlchemy 2 models + partial unique index uq_active_trip_seat
│   ├── schemas.py                 # Pydantic request/response contracts
│   ├── auth.py / accounts.py      # Password hashing, sessions, Google OIDC (PKCE) & account routes
│   ├── email_service.py           # Persistent Gmail API queue, lease locking & retry worker
│   ├── pdf_ticket.py              # Branded A4 PDF e-ticket generator (ReportLab)
│   ├── database.py / seeding.py   # DB session setup, schema upgrades & idempotent demo seeding
│   └── timeutils.py               # Timezone-safe helpers
├── frontend/                      # React 18 + TypeScript + Vite + Tailwind SPA
│   └── src/
│       ├── pages/                 # Home, Search, SeatBooking, Confirmation, Bookings, Account, Admin, Auth, About, Contact
│       ├── components/            # booking/, trips/, layout/, common/
│       ├── contexts/AuthContext.tsx
│       └── services/              # Typed API clients (apiClient, trips, bookings, accounts)
├── migrations/                    # Additive SQL migration script for email job columns
├── tests/                         # 27 Pytest tests across 3 modules
├── Dockerfile                     # Multi-stage non-root build with HEALTHCHECK
├── docker-compose.yml             # PostgreSQL 16 + FastAPI app stack
├── concurrency_check.py           # Two-thread race-condition verification script
├── ARCHITECTURE.md                # System & security architecture docs
├── RUNBOOK.md                     # Operational runbook & backup/recovery notes
└── FRONTEND_API_MAPPING.md        # Detailed frontend ↔ API contract mapping
```

---

## Local Setup

### Option A: Local Development (SQLite — zero DB setup)

**Backend:**
```bash
git clone https://github.com/Raj20042122/auvora-bus-booking-platform.git
cd auvora-bus-booking-platform

python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\activate
# macOS/Linux:        source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
The API initializes and idempotently seeds `busbooking.db` on startup (you can also run `python seed_data.py` explicitly).

**Frontend (separate terminal):**
```bash
cd frontend
npm ci
npm run dev
```
Open [http://localhost:5173](http://localhost:5173). Vite proxies API requests to `http://127.0.0.1:8000`.

### Option B: Docker Compose (PostgreSQL 16 + FastAPI + React bundle)
```bash
cp .env.example .env   # Fill in DB_USER, DB_PASSWORD, DB_NAME, DATABASE_URL
docker compose up -d --build
```
Open [http://localhost:8000](http://localhost:8000). Both the built SPA and API are served from the same origin.

### Running Checks Locally
```bash
ruff check app tests seed_data.py
pytest -q
cd frontend && npm run typecheck && npm run build
```

---

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Prod | PostgreSQL URL (`postgres://` / `postgresql://` normalized to `psycopg` 3). Production refuses SQLite. |
| `APP_ENV` | Prod | Set to `production` to enforce strict DB, CORS, and cookie safeguards. |
| `FRONTEND_URL` | Recommended | Exact deployed frontend origin (e.g., `https://auvora-bus-booking-platform.vercel.app`). |
| `APP_ALLOWED_ORIGINS` | Recommended | Comma-separated exact allowed CORS origins (no wildcards). |
| `COOKIE_SECURE` | Prod | `true` for HTTPS deployments. |
| `COOKIE_SAMESITE` | Cross-site | `none` when frontend (Vercel) and API (Render) are on different sites (`COOKIE_SECURE=true` required). |
| `ROVANA_ADMIN_TOKEN` | Optional | Long random secret enabling `/admin` and `/admin/*` endpoints via `X-Admin-Token`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` | Optional | Enable Google OIDC sign-in (callback: `<origin>/auth/google/callback`). |
| `GOOGLE_REFRESH_TOKEN` / `GOOGLE_SENDER_EMAIL` | Optional | Enable Gmail API PDF e-ticket emails over HTTPS (reuses Google OAuth client ID/secret; scope `https://www.googleapis.com/auth/gmail.send`). |
| `VITE_API_BASE_URL` | Frontend prod | Backend API origin without trailing slash (defaults in `frontend/.env.production`). |

See `.env.example` for a complete local template. Never commit real credentials.

---

## Deployment

- **Frontend (Vercel):** Set `VITE_API_BASE_URL` to your backend origin (e.g., `https://auvora-bus-booking-platform.onrender.com`). SPA routing is configured via `frontend/vercel.json`.
- **Backend (Render + Managed PostgreSQL):** Set `DATABASE_URL` to the Internal Database URL, `APP_ENV=production`, exact `FRONTEND_URL` & `APP_ALLOWED_ORIGINS`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`, and health check path `/health`. Start command:
  ```sh
  uvicorn app.main:app --host 0.0.0.0 --port $PORT
  ```
- **Schema upgrades:** On startup, `ensure_schema()` creates missing tables and applies additive upgrades safely. Note that Alembic is not used—rehearse upgrades against a staging copy and check for duplicate confirmed `(trip_id, seat_id)` rows before deploying. SQLite and PostgreSQL databases are never auto-copied or overwritten.
- **Self-hosted (AWS EC2 + Nginx):** Detailed backup (`pg_dump`/`pg_restore`), container recovery, and reverse-proxy setup are documented in [`RUNBOOK.md`](RUNBOOK.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## Author

**Pratush Raj** — Final-year B.Tech CSE Student · Backend, Full-Stack & Cloud/DevOps

- Portfolio: [portfolio-webiste-tau.vercel.app](https://portfolio-webiste-tau.vercel.app)
- GitHub: [@Raj20042122](https://github.com/Raj20042122)
- LinkedIn: [linkedin.com/in/pratush-raj](https://www.linkedin.com/in/pratush-raj/)
- Email: [pratushraj875@gmail.com](mailto:pratushraj875@gmail.com)
