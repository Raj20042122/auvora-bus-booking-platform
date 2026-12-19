# AUVORA frontend API mapping

The React frontend uses the FastAPI service directly. Local Vite requests are proxied to `BACKEND_ORIGIN`; production uses the same origin. All seeded operators, buses, schedules, distance and fares are simulated demonstration data.

| Method | Endpoint | Frontend use |
|---|---|---|
| GET | `/cities` | Supported city dropdowns |
| GET | `/routes` | Search direction resolution and route labels |
| GET | `/routes/{route_id}/stops` | Boarding/drop-off selection and confirmation |
| GET | `/trips?route_id=&travel_date=&bus_type=` | Search schedules, operators, times, demo fares and availability counts |
| GET | `/trips/{trip_id}` | Selected service and booking confirmation details |
| GET | `/trips/{trip_id}/seats` | Seat layout and database-backed availability |
| POST | `/bookings` | Create one or more seats under one generated PNR |
| GET | `/bookings/{pnr}?contact=email-or-phone` | Verify guest contact or use the owning account session to retrieve the reservation |
| PATCH | `/bookings/{pnr}/cancel?contact=email-or-phone` | Verify guest contact or use the owning account session to cancel all seats |
| POST | `/auth/register`, `/auth/login` | Create a passenger account or start an email/password session |
| GET | `/auth/me`; POST `/auth/logout` | Read the current account and revoke its session |
| GET | `/auth/google/start`, `/auth/google/callback` | Google OpenID Connect authorization-code flow with state, nonce and PKCE |
| GET/PATCH | `/account/profile` | Read or update name and mobile number; authentication email is read-only |
| GET/POST/PATCH/DELETE | `/account/passengers` | Manage passenger records scoped to the signed-in account |
| GET | `/account/bookings?status=all\|upcoming\|completed\|cancelled` | List bookings owned by the signed-in account |
| GET | `/account/bookings/{pnr}` | Read details for an account-owned booking |
| POST | `/account/bookings/claim` | Link a legacy guest booking after verifying PNR and booking email or phone |
| PATCH | `/account/bookings/{pnr}/cancel` | Cancel an eligible account-owned reservation |
| GET/POST/PATCH/DELETE | `/admin/*` | Protected inventory management; send `X-Admin-Token` |

## Passenger accounts

- Accounts use a normalized unique email address and PBKDF2-SHA256 password hashes. Session cookies are HttpOnly, SameSite=Lax, time-limited to 14 days, and backed by revocable server-side session records. Unsafe cookie-authenticated requests require an allowed `Origin` configured by `APP_ALLOWED_ORIGINS`.
- Google sign-in is optional until `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` are configured on the backend. The server validates the authorization state cookie, PKCE verifier, Google RS256 signature and OpenID Connect issuer, audience, expiry, nonce and verified-email claim.
- Google accounts may link to an existing account only after Google verifies the email. Provider identity uses Google's stable subject claim, not a frontend-provided user ID.
- Saved passenger CRUD, account booking history, detail, cancellation and booking claims all check the authenticated account on the backend. Guest bookings remain unassigned until claimed by PNR and matching booking email/phone; historical rows are not guessed or bulk-associated.
- Newly created bookings receive the current account reference when a valid passenger session is present. Guest booking creation remains supported. The nullable account foreign key uses `ON DELETE SET NULL` to preserve historical booking rows.
- The local schema upgrader creates the account tables and adds the nullable booking reference to an existing database. Set `COOKIE_SECURE=true` and configure `FRONTEND_URL`, `APP_ALLOWED_ORIGINS` and the production OAuth callback when deploying over HTTPS.

## Booking safeguards

- A booking supports up to six distinct seat IDs. The frontend collects a traveller's name, age, gender, email and phone for each selected seat; the backend verifies the passenger count and commits all seat rows in one transaction.
- A partial unique index on confirmed `(trip_id, seat_id)` reservations prevents duplicate seat bookings. A conflict returns HTTP `409`; the frontend refreshes availability.
- All seats in one reservation share the same PNR. Cancelling the PNR marks all booking rows cancelled so those seats are available again.
- Trip fare is stored in INR per seat; the reservation total equals fare × selected seats.
- Past travel dates are rejected. Unsupported cities are rejected; a supported city pair without a route returns an empty result list.
- Search responses include `X-Total-Results` and a human-readable `X-Search-Message` header, including when the result list is empty.
- A first search for another valid city pair and future date creates a small persistent set of clearly simulated buses, trips, stops, fares and seats in the database, so every listed-city pair has searchable inventory without prebuilding an enormous timetable.
- Schedule and fare values, operator identities, bus registrations, distances and durations are synthetic demo values, not live operator data or guaranteed quotes.

## Admin access

Set `ROVANA_ADMIN_TOKEN` in the backend process environment. Admin routes return `503` if no token is configured and require a constant-time checked `X-Admin-Token` header when enabled. The frontend `/admin` console stores the token in session storage only. For production, replace the shared-token demonstration with an established identity and role system.
