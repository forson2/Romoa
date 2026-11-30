"""Apply SQL migrations in order:  python -m app.migrate

Each file in migrations/ runs once, inside its own transaction, and is recorded in schema_migrations.
"""

from __future__ import annotations

import sys
from pathlib import Path

import psycopg

from .config import get_settings

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"


def migrate(url: str) -> list[str]:
    applied_now: list[str] = []
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())")
        done = {r[0] for r in conn.execute("SELECT name FROM schema_migrations").fetchall()}
        for path in sorted(MIGRATIONS.glob("*.sql")):
            if path.name in done:
                continue
            with conn.transaction():
                conn.execute(path.read_text(encoding="utf-8"))
                conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (path.name,))
            applied_now.append(path.name)
    return applied_now


def main() -> int:
    names = migrate(get_settings().database_url)
    print("Applied: " + ", ".join(names) if names else "Database is up to date.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
