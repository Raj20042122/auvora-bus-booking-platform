"""Passenger authentication, profile, saved passengers and private history API."""
import hmac
import os
import threading
import time
from collections import defaultdict, deque
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import (
    SESSION_COOKIE,
    attach_session_cookie,
    create_session,
    get_session_account,
    new_oauth_attempt,
    password_hash,
    require_same_origin,
    token_digest,
    verify_google_id_token,
    verify_password,
)
from app.database import get_db
from app.models import (
    Booking,
    Bus,
    OAuthAttempt,
    Operator,
    PassengerAccount,
    PassengerIdentity,
    PassengerSession,
    Route,
    SavedPassenger,
    Seat,
    Trip,
)
from app.schemas import (
    AccountLogin,
    AccountProfileUpdate,
    AccountRegister,
    BookingClaim,
    SavedPassengerCreate,
)
from app.timeutils import india_now

router = APIRouter()
_rate_lock = threading.Lock()
_auth_attempts: dict[str, deque[float]] = defaultdict(deque)


def account_response(account: PassengerAccount) -> dict:
    return {"id": account.id, "full_name": account.full_name, "email": account.email,
            "phone": account.phone, "created_at": account.created_at}


def require_account(request: Request, db: Session = Depends(get_db)) -> PassengerAccount:
    account = get_session_account(db, request.cookies.get(SESSION_COOKIE))
    if account is None:
        raise HTTPException(401, "Please sign in to continue")
    return account


def enforce_rate_limit(request: Request, action: str, maximum: int = 10) -> None:
    client = request.client.host if request.client else "unknown"
    key = f"{action}:{client}"
    now = time.monotonic()
    with _rate_lock:
        attempts = _auth_attempts[key]
        while attempts and now - attempts[0] > 300:
            attempts.popleft()
        if len(attempts) >= maximum:
            raise HTTPException(429, "Too many attempts. Please wait a few minutes and try again.")
        attempts.append(now)


def _frontend_url(path: str) -> str:
    return os.getenv("FRONTEND_URL", "http://127.0.0.1:5173").rstrip("/") + path


def _cookie_secure() -> bool:
    return os.getenv("COOKIE_SECURE", "").lower() in {"1", "true", "yes"} or os.getenv("APP_ENV", "development").lower() == "production"


def _clear_oauth_cookie(response: Response) -> None:
    response.delete_cookie("auvora_oauth_state", path="/auth/google/callback",
                           httponly=True, secure=_cookie_secure(), samesite="lax")


def _oauth_redirect(path: str) -> RedirectResponse:
    response = RedirectResponse(_frontend_url(path), status_code=303)
    _clear_oauth_cookie(response)
    return response


@router.post("/auth/register", status_code=201)
def register(data: AccountRegister, request: Request, response: Response,
             db: Session = Depends(get_db)):
    require_same_origin(request)
    enforce_rate_limit(request, "register", 5)
    if db.scalar(select(PassengerAccount.id).where(PassengerAccount.email == data.email)):
        raise HTTPException(409, "An account with this email already exists")
    account = PassengerAccount(full_name=data.full_name, email=data.email, phone=data.phone,
                               password_hash=password_hash(data.password))
    db.add(account)
    try:
        db.flush()
        raw, expires = create_session(db, account)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists") from exc
    attach_session_cookie(response, raw, expires)
    return account_response(account)


@router.post("/auth/login")
def login(data: AccountLogin, request: Request, response: Response,
          db: Session = Depends(get_db)):
    require_same_origin(request)
    enforce_rate_limit(request, "login")
    account = db.scalar(select(PassengerAccount).where(PassengerAccount.email == data.email))
    if not account or not account.active or not verify_password(data.password, account.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    raw, expires = create_session(db, account)
    attach_session_cookie(response, raw, expires)
    return account_response(account)


@router.get("/auth/me")
def current_user(account: PassengerAccount = Depends(require_account)):
    return account_response(account)


@router.post("/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    require_same_origin(request)
    raw = request.cookies.get(SESSION_COOKIE)
    if raw:
        session = db.scalar(select(PassengerSession).where(PassengerSession.token_hash == token_digest(raw)))
        if session and session.revoked_at is None:
            session.revoked_at = india_now().replace(tzinfo=None)
            db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/", httponly=True,
        secure=_cookie_secure(),
                           samesite="lax")
    return {"ok": True}


@router.get("/auth/google/start")
def google_start(request: Request, db: Session = Depends(get_db)):
    enforce_rate_limit(request, "google", 10)
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    redirect_uri = os.getenv("GOOGLE_REDIRECT_URI", "").strip()
    if not client_id or not redirect_uri or not os.getenv("GOOGLE_CLIENT_SECRET", "").strip():
        return RedirectResponse(_frontend_url("/sign-in?error=google-unconfigured"), status_code=303)
    state, attempt, challenge = new_oauth_attempt(db)
    query = urlencode({
        "client_id": client_id, "redirect_uri": redirect_uri, "response_type": "code",
        "scope": "openid email profile", "state": state, "nonce": attempt.nonce,
        "code_challenge": challenge, "code_challenge_method": "S256", "access_type": "online",
    })
    response = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{query}", status_code=302)
    response.set_cookie("auvora_oauth_state", state, httponly=True, secure=_cookie_secure(),
                        samesite="lax", max_age=600, path="/auth/google/callback")
    return response


@router.get("/auth/google/callback")
def google_callback(request: Request, db: Session = Depends(get_db)):
    state, code = request.query_params.get("state", ""), request.query_params.get("code", "")
    if request.query_params.get("error"):
        return _oauth_redirect("/sign-in?error=cancelled")
    browser_state = request.cookies.get("auvora_oauth_state", "")
    if not browser_state or not hmac.compare_digest(browser_state, state):
        return _oauth_redirect("/sign-in?error=google")
    attempt = db.scalar(select(OAuthAttempt).where(OAuthAttempt.state_hash == token_digest(state))) if state else None
    now = india_now().replace(tzinfo=None)
    if not attempt or attempt.expires_at <= now or not code:
        if attempt:
            db.delete(attempt)
            db.commit()
        return _oauth_redirect("/sign-in?error=google")
    verifier, nonce = attempt.code_verifier, attempt.nonce
    db.delete(attempt)
    db.commit()
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    redirect_uri = os.getenv("GOOGLE_REDIRECT_URI", "").strip()
    if not client_id or not client_secret or not redirect_uri:
        return _oauth_redirect("/sign-in?error=google")
    try:
        exchange = httpx.post("https://oauth2.googleapis.com/token", data={
            "code": code, "client_id": client_id, "client_secret": client_secret,
            "redirect_uri": redirect_uri, "grant_type": "authorization_code",
            "code_verifier": verifier,
        }, timeout=10.0)
        exchange.raise_for_status()
        claims = verify_google_id_token(exchange.json()["id_token"], client_id, nonce)
    except (httpx.HTTPError, KeyError, ValueError, HTTPException):
        return _oauth_redirect("/sign-in?error=google")

    subject, email = claims["sub"], claims["email"].strip().casefold()
    identity = db.scalar(select(PassengerIdentity).where(
        PassengerIdentity.provider == "google", PassengerIdentity.subject == subject))
    if identity:
        account = db.get(PassengerAccount, identity.account_id)
        if account is None or not account.active:
            return _oauth_redirect("/sign-in?error=google")
    else:
        account = db.scalar(select(PassengerAccount).where(PassengerAccount.email == email))
        if account and not account.active:
            return _oauth_redirect("/sign-in?error=google")
        if account is None:
            full_name = str(claims.get("name") or email.split("@", 1)[0]).strip()[:100]
            account = PassengerAccount(full_name=full_name, email=email, phone=None)
            db.add(account)
            db.flush()
        db.add(PassengerIdentity(account_id=account.id, provider="google", subject=subject, email=email))
    if account is None:
        return _oauth_redirect("/sign-in?error=google")
    try:
        db.flush()
        raw, expires = create_session(db, account)
    except IntegrityError:
        db.rollback()
        return _oauth_redirect("/sign-in?error=google")
    result = RedirectResponse(_frontend_url("/"), status_code=303)
    _clear_oauth_cookie(result)
    attach_session_cookie(result, raw, expires)
    return result


@router.get("/account/profile")
def profile(account: PassengerAccount = Depends(require_account)):
    return account_response(account)


@router.patch("/account/profile")
def update_profile(data: AccountProfileUpdate, request: Request,
                   account: PassengerAccount = Depends(require_account), db: Session = Depends(get_db)):
    require_same_origin(request)
    account.full_name, account.phone = data.full_name, data.phone
    db.commit()
    db.refresh(account)
    return account_response(account)


def passenger_response(row: SavedPassenger) -> dict:
    return {"id": row.id, "name": row.name, "age": row.age,
            "gender": row.gender, "label": row.label}


@router.get("/account/passengers")
def passengers(account: PassengerAccount = Depends(require_account), db: Session = Depends(get_db)):
    rows = db.scalars(select(SavedPassenger).where(SavedPassenger.account_id == account.id).order_by(SavedPassenger.id)).all()
    return [passenger_response(row) for row in rows]


@router.post("/account/passengers", status_code=201)
def add_passenger(data: SavedPassengerCreate, request: Request,
                  account: PassengerAccount = Depends(require_account), db: Session = Depends(get_db)):
    require_same_origin(request)
    row = SavedPassenger(account_id=account.id, **data.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return passenger_response(row)


@router.patch("/account/passengers/{passenger_id}")
def edit_passenger(passenger_id: int, data: SavedPassengerCreate, request: Request,
                   account: PassengerAccount = Depends(require_account), db: Session = Depends(get_db)):
    require_same_origin(request)
    row = db.scalar(select(SavedPassenger).where(
        SavedPassenger.id == passenger_id, SavedPassenger.account_id == account.id))
    if row is None:
        raise HTTPException(404, "Saved passenger not found")
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    db.commit()
    return passenger_response(row)


@router.delete("/account/passengers/{passenger_id}", status_code=204)
def remove_passenger(passenger_id: int, request: Request,
                     account: PassengerAccount = Depends(require_account), db: Session = Depends(get_db)):
    require_same_origin(request)
    row = db.scalar(select(SavedPassenger).where(
        SavedPassenger.id == passenger_id, SavedPassenger.account_id == account.id))
    if row is None:
        raise HTTPException(404, "Saved passenger not found")
    db.delete(row)
    db.commit()
    return Response(status_code=204)


def account_booking_response(db: Session, booking: Booking, trip: Trip, route: Route) -> dict:
    rows = db.scalars(select(Booking).where(Booking.pnr == booking.pnr).order_by(Booking.id)).all()
    seat_ids = [row.seat_id for row in rows]
    seat_names = dict(db.execute(select(Seat.id, Seat.seat_number).where(Seat.id.in_(seat_ids))).all())
    operator = db.scalar(select(Operator).join(Bus, Bus.operator_id == Operator.id).where(Bus.id == trip.bus_id)) if trip.bus_id else None
    return {
        "id": booking.id, "pnr": booking.pnr, "trip_id": booking.trip_id,
        "seat_id": booking.seat_id, "seat_ids": seat_ids,
        "seat_numbers": [seat_names[item] for item in seat_ids],
        "passenger_name": booking.passenger_name, "passenger_email": booking.passenger_email,
        "passenger_phone": booking.passenger_phone, "boarding_stop_id": booking.boarding_stop_id,
        "drop_stop_id": booking.drop_stop_id, "status": booking.status,
        "passengers": [{"seat_id": row.seat_id, "seat_number": seat_names[row.seat_id],
                        "name": row.passenger_name, "age": row.passenger_age,
                        "gender": row.passenger_gender, "email": row.passenger_email,
                        "phone": row.passenger_phone} for row in rows],
        "total_fare_inr": trip.fare_inr * len(seat_ids) if trip.fare_inr > 0 else None,
        "bus_name": trip.bus_name, "operator_name": operator.name if operator else None,
        "demo_label": operator.demo_label if operator else "DEMO DATA: simulated service.",
        "bus_type": trip.bus_type, "origin": route.origin,
        "destination": route.destination, "travel_date": trip.travel_date,
        "departure_at": trip.departure_at, "arrival_at": trip.arrival_at,
    }


@router.get("/account/bookings")
def booking_history(status: str = Query("all"), account: PassengerAccount = Depends(require_account),
                    db: Session = Depends(get_db)):
    if status not in {"all", "upcoming", "completed", "cancelled"}:
        raise HTTPException(422, "Unsupported booking history filter")
    query = select(Booking, Trip, Route).join(Trip, Booking.trip_id == Trip.id).join(Route, Trip.route_id == Route.id).where(Booking.passenger_account_id == account.id)
    today = india_now().date()
    now = india_now().replace(tzinfo=None)
    if status == "cancelled":
        query = query.where(Booking.status == "CANCELLED")
    elif status == "upcoming":
        query = query.where(
            Booking.status == "CONFIRMED",
            (Trip.travel_date > today)
            | ((Trip.travel_date == today) & (Trip.departure_at.is_(None) | (Trip.departure_at >= now))),
        )
    elif status == "completed":
        query = query.where(
            Booking.status == "CONFIRMED",
            (Trip.travel_date < today)
            | ((Trip.travel_date == today) & (Trip.departure_at < now)),
        )
    rows = db.execute(query.order_by(Trip.travel_date.desc(), Booking.created_at.desc())).all()
    seen: set[str] = set()
    result = []
    for booking, trip, route in rows:
        if booking.pnr not in seen:
            seen.add(booking.pnr)
            result.append(account_booking_response(db, booking, trip, route))
    return result


@router.get("/account/bookings/{pnr}")
def booking_detail(pnr: str, account: PassengerAccount = Depends(require_account),
                   db: Session = Depends(get_db)):
    booking = db.scalar(select(Booking).where(
        Booking.pnr == pnr, Booking.passenger_account_id == account.id))
    if booking is None:
        raise HTTPException(404, "Booking not found")
    trip = db.get(Trip, booking.trip_id)
    route = db.get(Route, trip.route_id) if trip else None
    if not trip or not route:
        raise HTTPException(404, "Booking details are unavailable")
    return account_booking_response(db, booking, trip, route)


@router.post("/account/bookings/claim")
def claim_booking(data: BookingClaim, request: Request,
                  account: PassengerAccount = Depends(require_account), db: Session = Depends(get_db)):
    require_same_origin(request)
    rows = db.scalars(select(Booking).where(Booking.pnr == data.pnr).order_by(Booking.id)).all()
    if not rows or not any(data.contact in {row.passenger_email.casefold(), row.passenger_phone.casefold()} for row in rows):
        raise HTTPException(404, "Booking not found for that PNR and contact")
    if any(row.passenger_account_id not in {None, account.id} for row in rows):
        raise HTTPException(409, "This booking is already linked to another account")
    for row in rows:
        row.passenger_account_id = account.id
    db.commit()
    trip = db.get(Trip, rows[0].trip_id)
    route = db.get(Route, trip.route_id) if trip else None
    if not trip or not route:
        raise HTTPException(404, "Booking details are unavailable")
    return account_booking_response(db, rows[0], trip, route)


@router.patch("/account/bookings/{pnr}/cancel")
def cancel_account_booking(pnr: str, request: Request,
                           account: PassengerAccount = Depends(require_account),
                           db: Session = Depends(get_db)):
    require_same_origin(request)
    rows = db.scalars(select(Booking).where(
        Booking.pnr == pnr, Booking.passenger_account_id == account.id).order_by(Booking.id)).all()
    if not rows:
        raise HTTPException(404, "Booking not found")
    if rows[0].status == "CANCELLED":
        raise HTTPException(400, "Booking already cancelled")
    trip = db.get(Trip, rows[0].trip_id)
    now = india_now()
    if trip and (trip.travel_date < now.date() or
                 (trip.travel_date == now.date() and trip.departure_at and
                  trip.departure_at < now.replace(tzinfo=None))):
        raise HTTPException(400, "Bookings for past trips can no longer be cancelled")
    for row in db.scalars(select(Booking).where(Booking.pnr == pnr)).all():
        row.status = "CANCELLED"
    db.commit()
    route = db.get(Route, trip.route_id) if trip else None
    if not trip or not route:
        raise HTTPException(404, "Booking details are unavailable")
    return account_booking_response(db, rows[0], trip, route)
