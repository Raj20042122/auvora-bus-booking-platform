"""Password/session helpers and Google OpenID Connect token verification."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from datetime import UTC, timedelta
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx
from fastapi import HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import OAuthAttempt, PassengerAccount, PassengerSession
from app.timeutils import india_now

SESSION_COOKIE = "auvora_session"
SESSION_DAYS = 14
PASSWORD_ITERATIONS = 600_000
_GOOGLE_KEYS: dict | None = None
_GOOGLE_KEYS_EXPIRES = 0.0


def password_hash(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PASSWORD_ITERATIONS)
    return "pbkdf2_sha256${}${}${}".format(
        PASSWORD_ITERATIONS,
        base64.urlsafe_b64encode(salt).decode().rstrip("="),
        base64.urlsafe_b64encode(digest).decode().rstrip("="),
    )


def verify_password(password: str, encoded: str | None) -> bool:
    try:
        algorithm, iterations, salt_text, digest_text = (encoded or "").split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = _unb64(salt_text)
        expected = _unb64(digest_text)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(iterations))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        hashlib.pbkdf2_hmac("sha256", password.encode(), b"auvora-invalid-login", PASSWORD_ITERATIONS)
        return False


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, account: PassengerAccount) -> tuple[str, object]:
    raw = secrets.token_urlsafe(48)
    expires = india_now().replace(tzinfo=None) + timedelta(days=SESSION_DAYS)
    db.add(PassengerSession(account_id=account.id, token_hash=token_digest(raw), expires_at=expires))
    db.commit()
    return raw, expires


def attach_session_cookie(response, raw: str, expires) -> None:
    same_site = os.getenv("COOKIE_SAMESITE", "lax").strip().lower()
    if same_site not in {"lax", "strict", "none"}:
        raise RuntimeError("COOKIE_SAMESITE must be one of: lax, strict, none")
    secure = os.getenv(
        "COOKIE_SECURE",
        os.getenv("APP_ENV", "development").lower() == "production",
    ) in {True, "true", "1", "yes"}
    if same_site == "none" and not secure:
        raise RuntimeError("COOKIE_SECURE=true is required when COOKIE_SAMESITE=none")
    response.set_cookie(
        SESSION_COOKIE,
        raw,
        httponly=True,
        secure=secure,
        samesite=same_site,
        max_age=SESSION_DAYS * 24 * 60 * 60,
        expires=expires.replace(tzinfo=ZoneInfo("Asia/Kolkata")).astimezone(UTC),
        path="/",
    )


def get_session_account(db: Session, raw: str | None) -> PassengerAccount | None:
    if not raw:
        return None
    now = india_now().replace(tzinfo=None)
    row = db.execute(
        select(PassengerSession, PassengerAccount)
        .join(PassengerAccount, PassengerSession.account_id == PassengerAccount.id)
        .where(
            PassengerSession.token_hash == token_digest(raw),
            PassengerSession.revoked_at.is_(None),
            PassengerSession.expires_at > now,
            PassengerAccount.active.is_(True),
        )
    ).first()
    return row[1] if row else None


def require_same_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin:
        referer = request.headers.get("referer")
        origin = f"{urlsplit(referer).scheme}://{urlsplit(referer).netloc}" if referer else ""
    configured = os.getenv("APP_ALLOWED_ORIGINS", "").strip()
    if configured:
        origins = configured.split(",")
    elif os.getenv("FRONTEND_URL", "").strip():
        origins = [os.environ["FRONTEND_URL"]]
    else:
        origins = [
            "http://127.0.0.1:5173", "http://localhost:5173",
            "http://127.0.0.1:5174", "http://localhost:5174",
        ]
    allowed = {item.strip().rstrip("/") for item in origins if item.strip()}
    if origin.rstrip("/") not in allowed:
        raise HTTPException(403, "Request origin is not allowed")


def _unb64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def verify_google_id_token(token: str, audience: str, expected_nonce: str) -> dict:
    """Verify Google RS256 JWT signature and OpenID Connect claims."""
    global _GOOGLE_KEYS, _GOOGLE_KEYS_EXPIRES
    try:
        header_part, payload_part, signature_part = token.split(".")
        header = json.loads(_unb64(header_part))
        claims = json.loads(_unb64(payload_part))
        if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
            raise ValueError("Unsupported token signing algorithm")
        if _GOOGLE_KEYS is None or time.time() >= _GOOGLE_KEYS_EXPIRES or header["kid"] not in _GOOGLE_KEYS:
            response = httpx.get("https://www.googleapis.com/oauth2/v3/certs", timeout=8.0)
            response.raise_for_status()
            _GOOGLE_KEYS = {key["kid"]: key for key in response.json()["keys"]}
            _GOOGLE_KEYS_EXPIRES = time.time() + 3600
        jwk = _GOOGLE_KEYS[header["kid"]]
        if (jwk.get("kty") != "RSA" or jwk.get("alg", "RS256") != "RS256"
                or jwk.get("use", "sig") != "sig"
                or "verify" not in jwk.get("key_ops", ["verify"])):
            raise ValueError("Invalid signing key")
        modulus = int.from_bytes(_unb64(jwk["n"]), "big")
        exponent = int.from_bytes(_unb64(jwk["e"]), "big")
        if modulus.bit_length() < 2048 or exponent < 3 or exponent % 2 == 0:
            raise ValueError("Invalid signing key size")
        signature = int.from_bytes(_unb64(signature_part), "big")
        key_length = (modulus.bit_length() + 7) // 8
        if len(_unb64(signature_part)) != key_length or signature >= modulus:
            raise ValueError("Invalid token signature")
        encoded_message = pow(signature, exponent, modulus).to_bytes(key_length, "big")
        digest_info = bytes.fromhex("3031300d060960864801650304020105000420") + hashlib.sha256(
            f"{header_part}.{payload_part}".encode()
        ).digest()
        padding_length = len(encoded_message) - len(digest_info) - 3
        expected_message = b"\x00\x01" + b"\xff" * padding_length + b"\x00" + digest_info
        if padding_length < 8 or not hmac.compare_digest(encoded_message, expected_message):
            raise ValueError("Invalid token signature")
        now = time.time()
        issuers = {"accounts.google.com", "https://accounts.google.com"}
        audiences = claims.get("aud")
        if isinstance(audiences, str):
            audiences = [audiences]
        if (
            claims.get("iss") not in issuers
            or audience not in (audiences or [])
            or (len(audiences or []) > 1 and claims.get("azp") != audience)
            or float(claims.get("exp", 0)) <= now
            or float(claims.get("iat", 0)) > now + 60
            or (claims.get("nbf") is not None and float(claims["nbf"]) > now + 60)
            or claims.get("nonce") != expected_nonce
            or claims.get("iat") is None
            or claims.get("email_verified") is not True
            or not claims.get("sub")
            or not claims.get("email")
        ):
            raise ValueError("Invalid OpenID Connect claims")
        return claims
    except (ValueError, KeyError, TypeError, IndexError, json.JSONDecodeError, httpx.HTTPError) as exc:
        raise HTTPException(401, "Google sign-in could not be verified") from exc


def new_oauth_attempt(db: Session) -> tuple[str, OAuthAttempt, str]:
    db.execute(delete(OAuthAttempt).where(OAuthAttempt.expires_at <= india_now().replace(tzinfo=None)))
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    nonce = secrets.token_urlsafe(32)
    row = OAuthAttempt(
        state_hash=token_digest(state),
        code_verifier=verifier,
        nonce=nonce,
        expires_at=india_now().replace(tzinfo=None) + timedelta(minutes=10),
    )
    db.add(row)
    db.commit()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    return state, row, challenge
