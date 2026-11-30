"""Sign up, email verification, sign in, and the signed-in user's profile."""

from __future__ import annotations

import hashlib
import hmac
import secrets

from fastapi import APIRouter, status

from ..config import get_settings
from ..deps import USER_COLS, Conn, User, api_error
from ..mailer import send_code
from ..schemas import ChangeEmailIn, CodeSentOut, LoginIn, ProfileIn, RegisterIn, TokenOut, UserOut, VerifyEmailIn
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(tags=["account"])

CODE_TTL_MINUTES = 15
RESEND_AFTER_SECONDS = 45
MAX_ATTEMPTS = 5


def _token(user: dict) -> TokenOut:
    s = get_settings()
    token = create_access_token(user["id"], user["role"], s.jwt_secret, s.jwt_ttl_minutes)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))


def _hash_code(user_id: object, code: str) -> str:
    # Keyed by the server secret and the user, so a leaked table can't be checked offline.
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _issue_code(conn: Conn, user: dict) -> None:
    code = f"{secrets.randbelow(1_000_000):06d}"
    conn.execute(
        """INSERT INTO email_codes (user_id, code_hash, expires_at, attempts, sent_at)
           VALUES (%s, %s, now() + make_interval(mins => %s), 0, now())
           ON CONFLICT (user_id) DO UPDATE
             SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now()""",
        (user["id"], _hash_code(user["id"], code), CODE_TTL_MINUTES),
    )
    send_code(user["email"], user["full_name"], code)


def _already_verified() -> Exception:
    return api_error(status.HTTP_409_CONFLICT, "already_verified", "Your email is already verified.")


@router.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, conn: Conn) -> TokenOut:
    if conn.execute("SELECT 1 FROM users WHERE email = %s", (body.email,)).fetchone():
        raise api_error(status.HTTP_409_CONFLICT, "email_taken", "An account with this email already exists.")
    role = "business" if body.account == "business" else "traveller"  # admins are never created here
    user = conn.execute(
        f"""INSERT INTO users (email, full_name, phone, password_hash, role)
            VALUES (%s, %s, %s, %s, %s) RETURNING {USER_COLS}""",
        (body.email, body.full_name, body.phone, hash_password(body.password), role),
    ).fetchone()
    _issue_code(conn, user)
    return _token(user)


@router.post("/auth/verify-email", response_model=UserOut)
def verify_email(body: VerifyEmailIn, user: User, conn: Conn) -> dict:
    if user["email_verified"]:
        raise _already_verified()
    row = conn.execute(
        "SELECT code_hash, expires_at < now() AS expired, attempts FROM email_codes WHERE user_id = %s FOR UPDATE",
        (user["id"],),
    ).fetchone()
    if row is None or row["expired"]:
        raise api_error(status.HTTP_410_GONE, "code_expired", "This code has expired. Tap Resend for a new one.")
    if row["attempts"] >= MAX_ATTEMPTS:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts", "Too many tries. Tap Resend for a new code.")
    if not hmac.compare_digest(row["code_hash"], _hash_code(user["id"], body.code)):
        conn.execute("UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = %s", (user["id"],))
        # Commit the failed attempt even though we answer with an error.
        conn.commit()
        raise api_error(status.HTTP_400_BAD_REQUEST, "wrong_code", "That code isn't right. Check the email and try again.")
    conn.execute("DELETE FROM email_codes WHERE user_id = %s", (user["id"],))
    return conn.execute(f"UPDATE users SET email_verified_at = now() WHERE id = %s RETURNING {USER_COLS}", (user["id"],)).fetchone()


@router.post("/auth/resend-code", response_model=CodeSentOut)
def resend_code(user: User, conn: Conn) -> CodeSentOut:
    if user["email_verified"]:
        raise _already_verified()
    row = conn.execute(
        "SELECT ceil(extract(epoch FROM sent_at + make_interval(secs => %s) - now()))::int AS wait FROM email_codes WHERE user_id = %s",
        (RESEND_AFTER_SECONDS, user["id"]),
    ).fetchone()
    if row is not None and row["wait"] > 0:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "resend_too_soon", f"Please wait {row['wait']} seconds before asking again.")
    _issue_code(conn, user)
    return CodeSentOut(email=user["email"], resend_after_seconds=RESEND_AFTER_SECONDS)


@router.post("/auth/change-email", response_model=UserOut)
def change_email(body: ChangeEmailIn, user: User, conn: Conn) -> dict:
    """Fix a mistyped email before it is verified. A new code goes to the new address."""
    if user["email_verified"]:
        raise _already_verified()
    if conn.execute("SELECT 1 FROM users WHERE email = %s AND id <> %s", (body.email, user["id"])).fetchone():
        raise api_error(status.HTTP_409_CONFLICT, "email_taken", "An account with this email already exists.")
    updated = conn.execute(f"UPDATE users SET email = %s WHERE id = %s RETURNING {USER_COLS}", (body.email, user["id"])).fetchone()
    _issue_code(conn, updated)
    return updated


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn, conn: Conn) -> TokenOut:
    row = conn.execute(f"SELECT {USER_COLS}, password_hash FROM users WHERE email = %s", (body.email,)).fetchone()
    if row is None or not verify_password(body.password, row["password_hash"]):
        raise api_error(status.HTTP_401_UNAUTHORIZED, "wrong_credentials", "Email or password is wrong.")
    row.pop("password_hash")
    return _token(row)


@router.get("/me", response_model=UserOut)
def me(user: User) -> dict:
    return user


_KEEP_IF_NULL = ("full_name", "needs", "interests")


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileIn, user: User, conn: Conn) -> dict:
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if not (v is None and k in _KEEP_IF_NULL)}
    if not changes:
        return user
    sets = ", ".join(f"{k} = %({k})s" for k in changes)
    return conn.execute(
        f"UPDATE users SET {sets} WHERE id = %(id)s RETURNING {USER_COLS}",
        {**changes, "id": user["id"]},
    ).fetchone()
