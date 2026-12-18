"""Messages from Romoa to all travellers, all businesses, or everyone. They appear at the top of each inbox."""

from __future__ import annotations

from fastapi import APIRouter, status
from psycopg import Connection

from ..deps import AdminUser, Conn, User, api_error
from ..schemas import RomoaMessageAdminOut, RomoaMessageIn, RomoaMessageOut
from .admin import _log

router = APIRouter(tags=["messages from Romoa"])

AUDIENCE_ROLES = {"travellers": ["traveller"], "businesses": ["business"], "everyone": ["traveller", "business"]}
KEEP_DAYS = 180  # older messages stop showing in inboxes


def _audiences_for(role: str) -> list[str]:
    return {"traveller": ["travellers", "everyone"], "business": ["businesses", "everyone"]}.get(role, [])


def for_user(conn: Connection, user: dict, unread_only: bool = False) -> list[dict]:
    """The messages this person should see, newest first."""
    aud = _audiences_for(user["role"])
    if not aud:
        return []
    return conn.execute(
        f"""SELECT m.id, m.audience, m.title, m.body, m.sent_at, (r.user_id IS NOT NULL) AS read
            FROM romoa_messages m LEFT JOIN romoa_message_reads r ON r.message_id = m.id AND r.user_id = %s
            WHERE m.withdrawn_at IS NULL AND m.audience = ANY(%s) AND m.sent_at > now() - interval '{KEEP_DAYS} days'
              {"AND r.user_id IS NULL" if unread_only else ""}
            ORDER BY m.sent_at DESC LIMIT 50""",
        (user["id"], aud),
    ).fetchall()


# ---------- everyone ----------
@router.get("/romoa-messages", response_model=list[RomoaMessageOut])
def my_messages(user: User, conn: Conn) -> list[dict]:
    return for_user(conn, user)


@router.get("/romoa-messages/{message_id}", response_model=RomoaMessageOut)
def open_message(message_id: int, user: User, conn: Conn) -> dict:
    """Open one message. Opening it marks it read."""
    m = next((x for x in for_user(conn, user) if x["id"] == message_id), None)
    if m is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "message_not_found", "This message isn't available any more.")
    conn.execute("INSERT INTO romoa_message_reads (message_id, user_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", (message_id, user["id"]))
    conn.execute(
        "INSERT INTO notification_reads (user_id, key) VALUES (%s, %s) ON CONFLICT DO NOTHING", (user["id"], f"romoa:{message_id}")
    )
    return {**m, "read": True}


# ---------- admin ----------
_ADMIN_SQL = """SELECT m.id, m.audience, m.title, m.body, m.sent_at, m.withdrawn_at, a.full_name AS sent_by,
       (SELECT count(*) FROM users u WHERE u.suspended_at IS NULL
          AND u.role::text = ANY(CASE m.audience WHEN 'travellers' THEN ARRAY['traveller'] WHEN 'businesses' THEN ARRAY['business']
                                      ELSE ARRAY['traveller', 'business'] END))::int AS reach,
       (SELECT count(*) FROM romoa_message_reads r WHERE r.message_id = m.id)::int AS reads
  FROM romoa_messages m LEFT JOIN users a ON a.id = m.sent_by"""


def _admin_row(conn: Connection, message_id: int) -> dict:
    row = conn.execute(_ADMIN_SQL + " WHERE m.id = %(id)s", {"id": message_id}).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "message_not_found", "Message not found.")
    return row


@router.get("/admin/romoa-messages", response_model=list[RomoaMessageAdminOut])
def admin_list(_: AdminUser, conn: Conn) -> list[dict]:
    return conn.execute(_ADMIN_SQL + " ORDER BY m.sent_at DESC LIMIT 100").fetchall()


@router.get("/admin/romoa-messages/reach")
def admin_reach(_: AdminUser, conn: Conn) -> dict[str, int]:
    """How many people each choice reaches right now."""
    r = conn.execute(
        """SELECT count(*) FILTER (WHERE role = 'traveller')::int AS travellers, count(*) FILTER (WHERE role = 'business')::int AS businesses
           FROM users WHERE suspended_at IS NULL"""
    ).fetchone()
    return {"travellers": r["travellers"], "businesses": r["businesses"], "everyone": r["travellers"] + r["businesses"]}


@router.post("/admin/romoa-messages", response_model=RomoaMessageAdminOut, status_code=status.HTTP_201_CREATED)
def admin_send(body: RomoaMessageIn, admin: AdminUser, conn: Conn) -> dict:
    row = conn.execute(
        "INSERT INTO romoa_messages (audience, title, body, sent_by) VALUES (%s, %s, %s, %s) RETURNING id",
        (body.audience, body.title, body.body, admin["id"]),
    ).fetchone()
    who = {"travellers": "all travellers", "businesses": "all businesses", "everyone": "everyone"}[body.audience]
    _log(conn, admin, f"Sent a message to {who}: {body.title}")
    return _admin_row(conn, row["id"])


@router.post("/admin/romoa-messages/{message_id}/withdraw", response_model=RomoaMessageAdminOut)
def admin_withdraw(message_id: int, admin: AdminUser, conn: Conn) -> dict:
    """Take a message back: it disappears from every inbox. People who already read it have seen it."""
    row = _admin_row(conn, message_id)
    if row["withdrawn_at"] is None:
        conn.execute("UPDATE romoa_messages SET withdrawn_at = now() WHERE id = %s", (message_id,))
        _log(conn, admin, f"Took back the message: {row['title']}")
    return _admin_row(conn, message_id)

