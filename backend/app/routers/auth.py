"""Sign up, email verification, sign in, and the signed-in user's profile."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..config import get_settings
from ..deps import USER_COLS, Conn, User, api_error, suspended_error
from psycopg.types.json import Jsonb

from ..mailer import send_admin_code, send_code, send_reset_code
from ..schemas import (
    AdminCodeIn, ChangeEmailIn, CodeSentOut, ForgotPasswordIn, LoginIn, ProfileIn, RegisterIn, ResetPasswordIn, TokenOut, UserOut,
    VerifyEmailIn,
)
from ..security import InvalidToken, create_access_token, decode_token, hash_password, verify_password

router = APIRouter(tags=["account"])

CODE_TTL_MINUTES = 15
RESEND_AFTER_SECONDS = 45
MAX_ATTEMPTS = 5

# Admin sign-in: password, then a 6-digit code by email every time.
ADMIN_CODE_TTL_MINUTES = 10
ADMIN_STEP_TTL_MINUTES = 15
ADMIN_SESSION_MINUTES = 12 * 60
ADMIN_LOCK_MINUTES = 15


def _token(user: dict) -> TokenOut:
    s = get_settings()
    if user["role"] == "admin":
        token = create_access_token(user["id"], "admin", s.jwt_secret, min(s.jwt_ttl_minutes, ADMIN_SESSION_MINUTES), mfa=True)
    else:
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
    row = conn.execute(
        f"SELECT {USER_COLS}, password_hash, suspended_at IS NOT NULL AS suspended FROM users WHERE email = %s", (body.email,)
    ).fetchone()
    if row is None or not verify_password(body.password, row["password_hash"]):
        raise api_error(status.HTTP_401_UNAUTHORIZED, "wrong_credentials", "Email or password is wrong.")
    row.pop("password_hash")
    if row.pop("suspended"):
        raise suspended_error()
    if row["role"] == "admin":
        return _admin_step(conn, row)
    return _token(row)


# ---------- forgot password: a code by email ----------
@router.post("/auth/forgot-password", response_model=CodeSentOut)
def forgot_password(body: ForgotPasswordIn, conn: Conn) -> CodeSentOut:
    """Always answers the same way, so nobody can use it to find out who has an account."""
    user = conn.execute(f"SELECT {USER_COLS} FROM users WHERE email = %s", (body.email,)).fetchone()
    if user is not None and user["role"] != "admin":  # admins reset through the owner, not by email alone
        recent = conn.execute(
            "SELECT 1 FROM password_resets WHERE user_id = %s AND sent_at > now() - make_interval(secs => %s)",
            (user["id"], RESEND_AFTER_SECONDS),
        ).fetchone()
        if recent is None:
            code = f"{secrets.randbelow(1_000_000):06d}"
            conn.execute(
                """INSERT INTO password_resets (user_id, code_hash, expires_at, attempts, sent_at)
                   VALUES (%s, %s, now() + make_interval(mins => %s), 0, now())
                   ON CONFLICT (user_id) DO UPDATE
                     SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now()""",
                (user["id"], _hash_code(user["id"], "reset:" + code), CODE_TTL_MINUTES),
            )
            send_reset_code(user["email"], user["full_name"], code)
    return CodeSentOut(email=body.email, resend_after_seconds=RESEND_AFTER_SECONDS)


@router.post("/auth/reset-password", response_model=TokenOut)
def reset_password(body: ResetPasswordIn, conn: Conn) -> TokenOut:
    wrong = api_error(status.HTTP_400_BAD_REQUEST, "wrong_code", "That code isn't right, or it has expired. Ask for a new one.")
    user = conn.execute(
        f"SELECT {USER_COLS}, suspended_at IS NOT NULL AS suspended FROM users WHERE email = %s AND role <> 'admin'", (body.email,)
    ).fetchone()
    if user is None:
        raise wrong
    if user.pop("suspended"):
        raise suspended_error()
    row = conn.execute(
        "SELECT code_hash, expires_at < now() AS expired, attempts FROM password_resets WHERE user_id = %s FOR UPDATE", (user["id"],)
    ).fetchone()
    if row is None or row["expired"]:
        raise wrong
    if row["attempts"] >= MAX_ATTEMPTS:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts", "Too many tries. Ask for a new code.")
    if not hmac.compare_digest(row["code_hash"], _hash_code(user["id"], "reset:" + body.code)):
        conn.execute("UPDATE password_resets SET attempts = attempts + 1 WHERE user_id = %s", (user["id"],))
        conn.commit()
        raise wrong
    conn.execute("DELETE FROM password_resets WHERE user_id = %s", (user["id"],))
    # The code came to their inbox, so the email is proven too.
    updated = conn.execute(
        f"""UPDATE users SET password_hash = %s, email_verified_at = COALESCE(email_verified_at, now())
            WHERE id = %s RETURNING {USER_COLS}""",
        (hash_password(body.password), user["id"]),
    ).fetchone()
    return _token(updated)


# ---------- admin sign-in: the emailed code ----------
def _lock_wait(conn: Conn, user_id: object) -> int:
    row = conn.execute(
        """SELECT ceil(extract(epoch FROM locked_until - now()) / 60)::int AS mins
           FROM admin_codes WHERE user_id = %s AND locked_until > now()""",
        (user_id,),
    ).fetchone()
    return row["mins"] if row else 0


def _locked_error(mins: int) -> Exception:
    return api_error(
        status.HTTP_429_TOO_MANY_REQUESTS, "admin_locked", f"Too many wrong codes. Admin sign-in is locked for {mins} more minutes."
    )


def _issue_admin_code(conn: Conn, user: dict) -> None:
    code = f"{secrets.randbelow(1_000_000):06d}"
    conn.execute(
        """INSERT INTO admin_codes (user_id, code_hash, expires_at, attempts, sent_at)
           VALUES (%s, %s, now() + make_interval(mins => %s), 0, now())
           ON CONFLICT (user_id) DO UPDATE
             SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now()""",
        (user["id"], _hash_code(user["id"], "admin:" + code), ADMIN_CODE_TTL_MINUTES),
    )
    send_admin_code(user["email"], user["full_name"], code)


def _admin_step(conn: Conn, user: dict) -> TokenOut:
    mins = _lock_wait(conn, user["id"])
    if mins:
        raise _locked_error(mins)
    _issue_admin_code(conn, user)
    s = get_settings()
    step = create_access_token(user["id"], "admin", s.jwt_secret, ADMIN_STEP_TTL_MINUTES, typ="admin_step")
    return TokenOut(access_token=step, user=UserOut.model_validate(user), needs_code=True, resend_after_seconds=RESEND_AFTER_SECONDS)


_bearer = HTTPBearer(auto_error=False)


def step_admin(conn: Conn, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> dict:
    """The admin who typed their password and now has to type the emailed code."""
    expired = api_error(status.HTTP_401_UNAUTHORIZED, "step_expired", "That took too long. Please log in again.")
    if creds is None:
        raise expired
    try:
        claims = decode_token(creds.credentials, get_settings().jwt_secret, typ="admin_step")
    except InvalidToken:
        raise expired from None
    row = conn.execute(
        f"SELECT {USER_COLS} FROM users WHERE id = %s AND role = 'admin' AND suspended_at IS NULL", (claims["sub"],)
    ).fetchone()
    if row is None:
        raise expired
    return row


StepAdmin = Annotated[dict, Depends(step_admin)]


@router.post("/auth/admin/verify", response_model=TokenOut)
def admin_verify(body: AdminCodeIn, user: StepAdmin, conn: Conn) -> TokenOut:
    mins = _lock_wait(conn, user["id"])
    if mins:
        raise _locked_error(mins)
    row = conn.execute(
        "SELECT code_hash, expires_at < now() AS expired, attempts FROM admin_codes WHERE user_id = %s FOR UPDATE",
        (user["id"],),
    ).fetchone()
    if row is None or row["code_hash"] is None or row["expired"]:
        raise api_error(status.HTTP_410_GONE, "code_expired", "This code has expired. Tap “Send a new code”.")
    if not hmac.compare_digest(row["code_hash"], _hash_code(user["id"], "admin:" + body.code)):
        attempts = row["attempts"] + 1
        if attempts >= MAX_ATTEMPTS:
            conn.execute(
                """UPDATE admin_codes SET attempts = 0, code_hash = NULL,
                     locked_until = now() + make_interval(mins => %s) WHERE user_id = %s""",
                (ADMIN_LOCK_MINUTES, user["id"]),
            )
            conn.execute(
                "INSERT INTO admin_log (admin_id, action) VALUES (%s, %s)", (user["id"], "Admin sign-in locked after 5 wrong codes")
            )
            conn.commit()
            raise _locked_error(ADMIN_LOCK_MINUTES)
        conn.execute("UPDATE admin_codes SET attempts = %s WHERE user_id = %s", (attempts, user["id"]))
        conn.commit()
        left = MAX_ATTEMPTS - attempts
        raise api_error(status.HTTP_400_BAD_REQUEST, "wrong_code", f"That code isn't right. {left} {'try' if left == 1 else 'tries'} left.")
    conn.execute("UPDATE admin_codes SET code_hash = NULL, attempts = 0, locked_until = NULL WHERE user_id = %s", (user["id"],))
    conn.execute("UPDATE users SET last_seen_at = now() WHERE id = %s", (user["id"],))
    conn.execute("INSERT INTO admin_log (admin_id, action) VALUES (%s, %s)", (user["id"], "Signed in to admin"))
    return _token(user)


@router.post("/auth/admin/resend", response_model=CodeSentOut)
def admin_resend(user: StepAdmin, conn: Conn) -> CodeSentOut:
    mins = _lock_wait(conn, user["id"])
    if mins:
        raise _locked_error(mins)
    row = conn.execute(
        "SELECT ceil(extract(epoch FROM sent_at + make_interval(secs => %s) - now()))::int AS wait FROM admin_codes WHERE user_id = %s",
        (RESEND_AFTER_SECONDS, user["id"]),
    ).fetchone()
    if row is not None and row["wait"] is not None and row["wait"] > 0:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "resend_too_soon", f"Please wait {row['wait']} seconds before asking again.")
    _issue_admin_code(conn, user)
    return CodeSentOut(email=user["email"], resend_after_seconds=RESEND_AFTER_SECONDS)


@router.get("/me", response_model=UserOut)
def me(user: User) -> dict:
    return user


_KEEP_IF_NULL = ("full_name", "needs", "interests")
_JSON = ("prefs", "safety_contacts")


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileIn, user: User, conn: Conn) -> dict:
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if not (v is None and k in _KEEP_IF_NULL + _JSON)}
    if not changes:
        return user
    for k in _JSON:
        if k in changes:
            changes[k] = Jsonb(changes[k])
    sets = ", ".join(f"{k} = %({k})s" for k in changes)
    return conn.execute(
        f"UPDATE users SET {sets} WHERE id = %(id)s RETURNING {USER_COLS}",
        {**changes, "id": user["id"]},
    ).fetchone()
