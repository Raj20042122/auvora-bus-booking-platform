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
| GET | `/bookings/{pnr}?contact=email-or-phone` | Verify a passenger contact and retrieve every seat, fare total and per-seat passenger details |
| PATCH | `/bookings/{pnr}/cancel` | Cancel all seats atomically under the PNR |
| GET/POST/PATCH/DELETE | `/admin/*` | Protected inventory management; send `X-Admin-Token` |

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
