"""Add, change or remove a Romoa admin. Only someone with access to the server can run this.

    python -m app.make_admin EMAIL "FULL NAME"          new admin (support), asks for their password
    python -m app.make_admin EMAIL "FULL NAME" --owner  new admin who can also change the fee
    python -m app.make_admin EMAIL --password           set a new password for an admin
    python -m app.make_admin EMAIL --owner              make an existing admin an owner
    python -m app.make_admin EMAIL --support            make an existing owner a support admin
    python -m app.make_admin EMAIL --remove             take admin access away (the account can't sign in any more)
    python -m app.make_admin --list                     show all admins

Admin accounts are separate from traveller and business accounts: use an email that isn't already on Romoa.
The very first admin is made an owner automatically. Every sign-in also needs a code sent to the admin's email.
"""

from __future__ import annotations

import getpass
import sys

import psycopg
from psycopg.rows import dict_row

from .config import get_settings
from .security import hash_password

FLAGS = {"--owner", "--support", "--remove", "--password", "--list"}


def _ask_password() -> str | None:
    password = getpass.getpass("Password for this admin (8+ characters, not used anywhere else): ")
    if password != getpass.getpass("Repeat password: "):
        print("Passwords do not match.")
        return None
    try:
        return hash_password(password)
    except ValueError as exc:
        print(exc)
        return None


def _log(conn: psycopg.Connection, text: str) -> None:
    conn.execute("INSERT INTO admin_log (admin_id, action) VALUES (NULL, %s)", (f"Server: {text}",))


def main(argv: list[str]) -> int:
    flags = {a for a in argv if a in FLAGS}
    unknown = [a for a in argv if a.startswith("--") and a not in FLAGS]
    words = [a for a in argv if not a.startswith("--")]
    if unknown or (not words and "--list" not in flags):
        print(__doc__)
        return 2

    with psycopg.connect(get_settings().database_url, row_factory=dict_row) as conn:
        if "--list" in flags:
            rows = conn.execute(
                """SELECT email, full_name, admin_level, suspended_at IS NOT NULL AS off, last_seen_at
                   FROM users WHERE role = 'admin' ORDER BY admin_level, full_name"""
            ).fetchall()
            for r in rows:
                seen = r["last_seen_at"].strftime("%d %b %Y %H:%M") if r["last_seen_at"] else "never"
                state = "removed" if r["off"] else r["admin_level"]
                print(f"{r['email']:<36} {r['full_name']:<24} {state:<8} last sign-in: {seen}")
            if not rows:
                print("No admins yet.")
            return 0

        email = words[0].strip().lower()
        user = conn.execute("SELECT id, role, admin_level, full_name FROM users WHERE email = %s", (email,)).fetchone()

        if "--remove" in flags:
            if user is None or user["role"] != "admin":
                print(f"{email} is not an admin.")
                return 1
            owners = conn.execute("SELECT count(*) AS n FROM users WHERE role = 'admin' AND admin_level = 'owner' AND suspended_at IS NULL")
            if user["admin_level"] == "owner" and owners.fetchone()["n"] <= 1:
                print("This is the last owner. Make another admin an owner first (--owner).")
                return 1
            # Keep the row so the activity log still shows who did what; the account can no longer sign in.
            conn.execute("UPDATE users SET suspended_at = now() WHERE id = %s", (user["id"],))
            conn.execute("DELETE FROM admin_codes WHERE user_id = %s", (user["id"],))
            _log(conn, f"removed admin {user['full_name']}")
            print(f"{email} can no longer sign in to admin.")
            return 0

        if user is not None and user["role"] != "admin":
            print(f"{email} is already a {user['role']} account. Admins need their own email, e.g. yourname+admin@gmail.com.")
            return 1

        if user is None:
            if len(words) < 2 or not words[1].strip():
                print('New admins need a name:  python -m app.make_admin EMAIL "FULL NAME"')
                return 2
            pw_hash = _ask_password()
            if pw_hash is None:
                return 1
            has_owner = conn.execute("SELECT 1 FROM users WHERE role = 'admin' AND admin_level = 'owner'").fetchone()
            level = "owner" if ("--owner" in flags or not has_owner) else "support"
            conn.execute(
                """INSERT INTO users (email, full_name, password_hash, role, admin_level, email_verified_at)
                   VALUES (%s, %s, %s, 'admin', %s, now())""",
                (email, words[1].strip(), pw_hash, level),
            )
            _log(conn, f"added {words[1].strip()} as {level} admin")
            print(f"{email} is now a Romoa admin ({level}). They sign in in the app with this password, then a code sent to {email}.")
            return 0

        changed = False
        if "--password" in flags:
            pw_hash = _ask_password()
            if pw_hash is None:
                return 1
            conn.execute("UPDATE users SET password_hash = %s, suspended_at = NULL WHERE id = %s", (pw_hash, user["id"]))
            conn.execute("DELETE FROM admin_codes WHERE user_id = %s", (user["id"],))
            _log(conn, f"set a new password for {user['full_name']}")
            print("Password changed.")
            changed = True
        for flag, level in (("--owner", "owner"), ("--support", "support")):
            if flag in flags:
                conn.execute("UPDATE users SET admin_level = %s WHERE id = %s", (level, user["id"]))
                _log(conn, f"made {user['full_name']} {level}")
                print(f"{email} is now {level}.")
                changed = True
        if not changed:
            print(f"{email} is already an admin ({user['admin_level']}). Nothing changed.")
        return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
