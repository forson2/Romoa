"""Password hashing (scrypt, from the standard library) and access tokens (JWT)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt

_N, _R, _P, _DKLEN = 2**14, 8, 1, 32
_ALGORITHM = "HS256"


class InvalidToken(Exception):
    """The token is missing, malformed, expired or signed with another key."""


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def hash_password(password: str) -> str:
    if not 8 <= len(password) <= 128:
        raise ValueError("Password must be 8 to 128 characters.")
    salt = os.urandom(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=_DKLEN)
    return f"scrypt${_N}${_R}${_P}${_b64(salt)}${_b64(key)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, key = stored.split("$")
        if scheme != "scrypt":
            return False
        expected = _unb64(key)
        actual = hashlib.scrypt(password.encode(), salt=_unb64(salt), n=int(n), r=int(r), p=int(p), dklen=len(expected))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual, expected)


def create_access_token(user_id: UUID | str, role: str, secret: str, ttl_minutes: int, *, typ: str = "access", mfa: bool = False) -> str:
    """typ "access" opens the API. typ "admin_step" only lets an admin type their emailed code.
    mfa marks an admin token made after the code was typed; admin tokens without it are refused."""
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "role": role,
        "typ": typ,
        "iat": now,
        "exp": now + timedelta(minutes=ttl_minutes),
    }
    if mfa:
        payload["mfa"] = True
    return jwt.encode(payload, secret, algorithm=_ALGORITHM)


def decode_token(token: str, secret: str, typ: str = "access") -> dict:
    """Return the claims of a valid token of the given type, with "sub" as a UUID."""
    try:
        payload = jwt.decode(token, secret, algorithms=[_ALGORITHM], options={"require": ["exp", "sub"]})
        if payload.get("typ") != typ:
            raise InvalidToken
        payload["sub"] = UUID(payload["sub"])
        return payload
    except (jwt.PyJWTError, ValueError, KeyError) as exc:
        raise InvalidToken from exc


def decode_access_token(token: str, secret: str) -> UUID:
    """Return the user id inside a valid access token."""
    return decode_token(token, secret)["sub"]
