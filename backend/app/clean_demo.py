"""Remove every piece of sample data that `python -m app.seed` added:

    python -m app.clean_demo          shows what would be deleted, changes nothing
    python -m app.clean_demo --yes    deletes it

Deleted: the demo accounts (…@demo.romoa.app) and everything they own or did (their stays and services,
rooms, bookings, chats, reviews, trips), bookings anyone made at a demo place, the sample reviews and
comments, the starting ratings, the sample map places, and the sample destinations (Mombasa, Lisbon) with
their places, photos and trips. Zanzibar and Kyoto are real Romoa destinations too, so they stay: only their
sample content goes, and `python -m app.add_destinations --yes` fills in their real details. A real
business that had picked a sample city goes back to draft with no city and is asked to pick its city
again. Everything runs in one transaction: it all goes, or nothing does. Real accounts, admins and their own data are never touched.
"""

from __future__ import annotations

import sys

import psycopg

from .config import get_settings
from .seed import COMMENTS, DESTINATIONS, PLACES, REVIEWS
from .world_destinations import DESTINATIONS as REAL

DEMO = "%@demo.romoa.app"

# (label, SQL). %(u)s = demo account ids, %(b)s = demo place ids, %(k)s = booking ids, %(r)s = booking refs.
STEPS: list[tuple[str, str]] = [
    ("payments", "DELETE FROM payments WHERE booking_id = ANY(%(k)s::uuid[])"),
    ("booking extras", "DELETE FROM booking_extras WHERE booking_id = ANY(%(k)s::uuid[])"),
    ("booking history", "DELETE FROM booking_events WHERE booking_id = ANY(%(k)s::uuid[]) OR actor_id = ANY(%(u)s::uuid[])"),
    ("messages", "DELETE FROM messages WHERE booking_id = ANY(%(k)s::uuid[]) OR sender_id = ANY(%(u)s::uuid[])"),
    ("disputes", "DELETE FROM disputes WHERE booking_id = ANY(%(k)s::uuid[]) OR opened_by = ANY(%(u)s::uuid[])"),
    ("guest reports", "DELETE FROM guest_reports WHERE booking_id = ANY(%(k)s::uuid[]) OR reporter_id = ANY(%(u)s::uuid[])"),
    ("help questions", "DELETE FROM help_tickets WHERE booking_ref = ANY(%(r)s::text[]) OR user_id = ANY(%(u)s::uuid[])"),
    ("bookings", "DELETE FROM bookings WHERE id = ANY(%(k)s::uuid[])"),
    ("demo stays and services", "DELETE FROM businesses WHERE id = ANY(%(b)s::uuid[])"),
    ("demo accounts", "DELETE FROM users WHERE id = ANY(%(u)s::uuid[])"),
]


def _deleted(conn: psycopg.Connection, sql: str, params: tuple = ()) -> int:
    """Run a DELETE and say how many rows it removed."""
    return len(conn.execute(sql + " RETURNING 1", params).fetchall())


def clean(url: str, really: bool) -> None:
    with psycopg.connect(url) as conn:
        users = [r[0] for r in conn.execute("SELECT id FROM users WHERE email LIKE %s AND role <> 'admin'", (DEMO,))]
        places = [r[0] for r in conn.execute("SELECT id FROM businesses WHERE owner_id = ANY(%s::uuid[])", (users,))]
        bks = conn.execute(
            "SELECT id, ref FROM bookings WHERE traveller_id = ANY(%s::uuid[]) OR business_id = ANY(%s::uuid[])", (users, places)
        ).fetchall()
        ids = {"u": users, "b": places, "k": [r[0] for r in bks], "r": [r[1] for r in bks]}
        report: list[tuple[str, int]] = [
            ("demo accounts", len(users)),
            ("demo stays and services", len(places)),
            ("bookings (with their chats and payments)", len(bks)),
        ]
        for _label, sql in STEPS:
            conn.execute(sql, ids)

        # Sample reviews and comments have no author account; they were written by the seed.
        names = [r[1] for r in REVIEWS] + [c[1] for c in COMMENTS]
        report.append(("sample reviews", _deleted(conn, "DELETE FROM reviews WHERE author_id IS NULL AND author_name = ANY(%s)", (names,))))
        report.append(("sample comments", _deleted(conn, "DELETE FROM destination_comments WHERE user_id IS NULL AND author_name = ANY(%s)", (names,))))

        slugs = [d["slug"] for d in DESTINATIONS]
        # Sample cities that are also real Romoa destinations (Zanzibar, Kyoto) stay: only their sample content goes,
        # and `python -m app.add_destinations --yes` gives them their full real details.
        real = {d["name"].lower() for d in REAL}
        keep = [d["slug"] for d in DESTINATIONS if d["name"].lower() in real]
        has_user = conn.execute(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'destination_ratings' AND column_name = 'user_id'"
        ).fetchone()
        rated = "user_id IS NULL AND " if has_user else ""
        report.append(("starting ratings", _deleted(conn, f"DELETE FROM destination_ratings WHERE {rated}destination_id IN (SELECT id FROM destinations WHERE slug = ANY(%s))", (slugs,))))

        deleted_places = 0
        for dest, _kind, _tag, name, *_ in PLACES:
            deleted_places += _deleted(
                conn, "DELETE FROM places WHERE name = %s AND destination_id = (SELECT id FROM destinations WHERE slug = %s)", (name, dest)
            )
        report.append(("sample map places", deleted_places))

        # Sample destinations go, with their places, photos and trips. Admin makes the real ones in Admin › Places.
        # A real business that had picked one goes back to draft with no city, and is asked to pick its city again.
        slugs_ids = [r[0] for r in conn.execute("SELECT id FROM destinations WHERE slug = ANY(%s) AND NOT slug = ANY(%s)", (slugs, keep))]
        moved = conn.execute(
            """UPDATE businesses SET destination_id = NULL,
                      status = CASE WHEN status IN ('pending_review', 'verified') THEN 'draft'::listing_status ELSE status END,
                      review_note = 'Romoa has changed its cities. Pick the city your business is in, then send the listing for checking again.'
               WHERE destination_id = ANY(%s::int[]) RETURNING name""",
            (slugs_ids,),
        ).fetchall()
        report.append(("trips to sample destinations", _deleted(conn, "DELETE FROM trips WHERE destination_id = ANY(%s::int[])", (slugs_ids,))))
        conn.execute(
            "UPDATE plan_items SET place_id = NULL WHERE place_id IN (SELECT id FROM places WHERE destination_id = ANY(%s::int[]))", (slugs_ids,)
        )
        conn.execute("DELETE FROM places WHERE destination_id = ANY(%s::int[])", (slugs_ids,))
        report.append(("sample destinations", _deleted(conn, "DELETE FROM destinations WHERE id = ANY(%s::int[])", (slugs_ids,))))
        kept = [r[0] for r in moved]

        width = max(len(k) for k, _ in report)
        print("Sample data " + ("deleted:" if really else "that would be deleted:"))
        for k, n in report:
            print(f"  {k.ljust(width)}  {n}")
        if kept:
            print("These businesses had picked a sample city. They are back in draft and will be asked to pick their city again:")
            for name in kept:
                print(f"  - {name}")
        if really:
            conn.commit()
            print("Done. Real accounts, admins and their data were not touched.")
        else:
            conn.rollback()
            print("Nothing was changed. Run again with --yes to delete.")


def main() -> int:
    clean(get_settings().database_url, "--yes" in sys.argv[1:])
    return 0


if __name__ == "__main__":
    sys.exit(main())
