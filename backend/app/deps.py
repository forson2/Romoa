"""Who is calling: token checks and role checks."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg import Connection
from psycopg.rows import DictRow

from .config import get_settings
from .db import get_conn
from .security import InvalidToken, decode_token

_bearer = HTTPBearer(auto_error=False)

Conn = Annotated[Connection[DictRow], Depends(get_conn)]

# Columns returned for "the signed-in user" everywhere (matches schemas.UserOut).
USER_COLS = (
    "id, email, full_name, phone, role, needs, (email_verified_at IS NOT NULL) AS email_verified, "
    "interests, budget, business_name, business_kind, city, admin_level, created_at, prefs, safety_contacts"
)


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def suspended_error() -> HTTPException:
    return api_error(
        status.HTTP_403_FORBIDDEN, "account_suspended", "This account is suspended. Email help@romoa.app if you think this is a mistake."
    )


def current_user_optional(
    conn: Conn,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> dict | None:
    if creds is None:
        return None
    try:
        claims = decode_token(creds.credentials, get_settings().jwt_secret)
    except InvalidToken:
        raise api_error(status.HTTP_401_UNAUTHORIZED, "invalid_token", "Please sign in again.") from None
    row = conn.execute(
        f"SELECT {USER_COLS}, suspended_at IS NOT NULL AS suspended FROM users WHERE id = %s",
        (claims["sub"],),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_401_UNAUTHORIZED, "invalid_token", "Please sign in again.")
    if row.pop("suspended"):
        raise suspended_error()
    # An admin token only counts if it was made after the emailed code was typed.
    if row["role"] == "admin" and not claims.get("mfa"):
        raise api_error(status.HTTP_401_UNAUTHORIZED, "invalid_token", "Please sign in again.")
    return row


def current_user(user: Annotated[dict | None, Depends(current_user_optional)]) -> dict:
    if user is None:
        raise api_error(status.HTTP_401_UNAUTHORIZED, "not_signed_in", "Please sign in.")
    return user


def verified_user(user: Annotated[dict, Depends(current_user)]) -> dict:
    if not user["email_verified"]:
        raise api_error(status.HTTP_403_FORBIDDEN, "email_not_verified", "Please verify your email first.")
    return user


def business_user(user: Annotated[dict, Depends(current_user)]) -> dict:
    if user["role"] not in ("business", "admin"):
        raise api_error(status.HTTP_403_FORBIDDEN, "forbidden", "Business accounts only.")
    return user


def admin_user(user: Annotated[dict, Depends(current_user)]) -> dict:
    if user["role"] != "admin":
        raise api_error(status.HTTP_403_FORBIDDEN, "forbidden", "Admins only.")
    return user


def owner_admin(user: Annotated[dict, Depends(admin_user)]) -> dict:
    if user["admin_level"] != "owner":
        raise api_error(status.HTTP_403_FORBIDDEN, "owner_only", "Only the Romoa owner can do this.")
    return user


OptionalUser = Annotated[dict | None, Depends(current_user_optional)]
User = Annotated[dict, Depends(current_user)]
VerifiedUser = Annotated[dict, Depends(verified_user)]
BusinessUser = Annotated[dict, Depends(business_user)]
AdminUser = Annotated[dict, Depends(admin_user)]
OwnerAdmin = Annotated[dict, Depends(owner_admin)]
