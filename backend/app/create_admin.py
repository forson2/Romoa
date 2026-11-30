"""Create (or promote) a Romoa admin:  python -m app.create_admin you@example.com "Your Name"

Asks for the password without showing it. Admins can never be created through the API.
"""

from __future__ import annotations

import getpass
import sys

import psycopg

from .config import get_settings
from .security import hash_password


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print('Usage: python -m app.create_admin EMAIL "FULL NAME"')
        return 2
    email, name = argv[0].strip().lower(), argv[1].strip()
    password = getpass.getpass("Password (8+ characters): ")
    if password != getpass.getpass("Repeat password: "):
        print("Passwords do not match.")
        return 1
    try:
        pw_hash = hash_password(password)
    except ValueError as exc:
        print(exc)
        return 1
    with psycopg.connect(get_settings().database_url) as conn:
        conn.execute(
            """INSERT INTO users (email, full_name, password_hash, role, email_verified_at) VALUES (%s, %s, %s, 'admin', now())
               ON CONFLICT (email) DO UPDATE
                 SET role = 'admin', password_hash = EXCLUDED.password_hash,
                     email_verified_at = COALESCE(users.email_verified_at, now())""",
            (email, name, pw_hash),
        )
    print(f"{email} is now an admin.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
