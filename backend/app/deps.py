"""Who is calling: token checks and role checks."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg import Connection
from psycopg.rows import DictRow

from .config import get_settings
from .db import get_conn
from .security import InvalidToken, decode_access_token

_bearer = HTTPBearer(auto_error=False)

Conn = Annotated[Connection[DictRow], Depends(get_conn)]

# Columns returned for "the signed-in user" everywhere (matches schemas.UserOut).
USER_COLS = (
    "id, email, full_name, phone, role, needs, (email_verified_at IS NOT NULL) AS email_verified, "
    "interests, budget, business_name, business_kind, city, created_at"
)


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def current_user_optional(
    conn: Conn,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> dict | None:
    if creds is None:
        return None
    try:
        user_id = decode_access_token(creds.credentials, get_settings().jwt_secret)
    except InvalidToken:
        raise api_error(status.HTTP_401_UNAUTHORIZED, "invalid_token", "Please sign in again.") from None
    row = conn.execute(
        f"SELECT {USER_COLS} FROM users WHERE id = %s",
        (user_id,),
    ).fetchone()
    if row is None:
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


OptionalUser = Annotated[dict | None, Depends(current_user_optional)]
User = Annotated[dict, Depends(current_user)]
VerifiedUser = Annotated[dict, Depends(verified_user)]
BusinessUser = Annotated[dict, Depends(business_user)]
AdminUser = Annotated[dict, Depends(admin_user)]
