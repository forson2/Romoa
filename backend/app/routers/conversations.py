"""Messages between a traveller and a place. One conversation per traveller and place; it can start before a booking."""

from uuid import UUID

from fastapi import APIRouter, status
from psycopg import Connection

from ..deps import Conn, User, api_error
from ..schemas import ConversationOut, MessageIn, MessageOut, MuteIn, ReportIn, StartConversationIn

router = APIRouter(prefix="/conversations", tags=["messages"])

# The booking a conversation is about: the current one, else the latest stay.
LATEST_BOOKING = """LEFT JOIN LATERAL (
    SELECT bk.id, bk.status, bk.check_in, bk.check_out, r.name AS room_name
    FROM bookings bk JOIN rooms r ON r.id = bk.room_id
    WHERE bk.traveller_id = c.traveller_id AND bk.business_id = c.business_id
      AND bk.status IN ('held', 'checked_in', 'completed')
    ORDER BY (bk.status IN ('held', 'checked_in')) DESC, bk.check_in DESC LIMIT 1) lb ON true"""

TAG_SQL = "CASE WHEN lb.status IN ('held', 'checked_in') THEN 'booked' WHEN lb.status = 'completed' THEN 'stayed' ELSE 'question' END"

CONTEXT_SQL = """CASE WHEN lb.id IS NULL THEN 'Question before booking'
  ELSE lb.room_name || ' · ' || to_char(lb.check_in, 'FMDD Mon') || ' – ' || to_char(lb.check_out, 'FMDD Mon') END"""

LAST_MESSAGE = """LEFT JOIN LATERAL (
    SELECT m.body, m.from_guest, m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) last ON true"""

GUEST_LIST_SQL = f"""SELECT c.id, b.id AS business_id, b.name AS business_name, b.kind AS business_kind, b.logo_url,
    (SELECT p.url FROM business_photos p WHERE p.business_id = b.id ORDER BY p.position, p.id LIMIT 1) AS cover,
    d.name AS destination_name, {TAG_SQL} AS tag, {CONTEXT_SQL} AS context, lb.id AS booking_id,
    COALESCE(last.body, '') AS last_message, COALESCE(last.from_guest, true) AS last_mine,
    COALESCE(last.created_at, c.created_at) AS last_at,
    (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id AND NOT m.from_guest AND m.read_at IS NULL)::int AS unread,
    c.guest_muted AS muted,
    (SELECT round(avg(v.rating)::numeric, 1)::float8 FROM reviews v WHERE v.business_id = b.id) AS rating,
    COALESCE((SELECT min(r.price_cents) FROM rooms r WHERE r.business_id = b.id AND r.is_active),
             (SELECT min(e.price_cents) FROM extras e WHERE e.business_id = b.id AND e.is_active)) AS from_cents,
    b.currency,
    (SELECT round(avg(extract(epoch FROM (bk.accepted_at - bk.created_at)) / 3600)::numeric, 1)::float8
       FROM bookings bk WHERE bk.business_id = b.id AND bk.accepted_at IS NOT NULL
         AND bk.created_at > now() - interval '90 days') AS answer_hours
  FROM conversations c
  JOIN businesses b ON b.id = c.business_id
  JOIN destinations d ON d.id = b.destination_id
  {LATEST_BOOKING}
  {LAST_MESSAGE}"""


# ---------- shared by the traveller and the business side ----------
def conversation_for(conn: Connection, traveller_id: UUID, business_id: UUID) -> UUID:
    row = conn.execute(
        """INSERT INTO conversations (traveller_id, business_id) VALUES (%s, %s)
           ON CONFLICT (traveller_id, business_id) DO UPDATE SET traveller_id = EXCLUDED.traveller_id
           RETURNING id""",
        (traveller_id, business_id),
    ).fetchone()
    return row["id"]


def messages_of(conn: Connection, conversation_id: UUID, guest_side: bool) -> list[dict]:
    """Every message, oldest first. Opening the chat marks the other side's messages as read."""
    conn.execute(
        "UPDATE messages SET read_at = now() WHERE conversation_id = %s AND from_guest = %s AND read_at IS NULL",
        (conversation_id, not guest_side),
    )
    return conn.execute(
        """SELECT id, from_guest, (from_guest = %s) AS mine, body, lang, created_at
           FROM messages WHERE conversation_id = %s ORDER BY id""",
        (guest_side, conversation_id),
    ).fetchall()


def send(conn: Connection, conversation_id: UUID, sender_id: UUID, guest_side: bool, body: MessageIn) -> list[dict]:
    recent = conn.execute(
        "SELECT count(*) AS n FROM messages WHERE sender_id = %s AND created_at > now() - interval '1 hour'", (sender_id,)
    ).fetchone()["n"]
    if recent >= 60:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_messages", "Please wait a little before sending more.")
    booking = conn.execute(
        """SELECT bk.id FROM conversations c JOIN bookings bk ON bk.traveller_id = c.traveller_id AND bk.business_id = c.business_id
           WHERE c.id = %s AND bk.status IN ('held', 'checked_in') ORDER BY bk.check_in LIMIT 1""",
        (conversation_id,),
    ).fetchone()
    conn.execute(
        """INSERT INTO messages (conversation_id, booking_id, sender_id, from_guest, body, lang)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (conversation_id, booking["id"] if booking else None, sender_id, guest_side, body.body, body.lang),
    )
    conn.execute("UPDATE conversations SET last_at = now() WHERE id = %s", (conversation_id,))
    return messages_of(conn, conversation_id, guest_side)


def report(conn: Connection, conversation_id: UUID, reporter_id: UUID, by_guest: bool, reason: str) -> dict:
    conn.execute(
        """INSERT INTO guest_reports (conversation_id, reporter_id, reason, by_guest) VALUES (%s, %s, %s, %s)
           ON CONFLICT (conversation_id, reporter_id) WHERE conversation_id IS NOT NULL
           DO UPDATE SET reason = EXCLUDED.reason, created_at = now()""",
        (conversation_id, reporter_id, reason, by_guest),
    )
    return {"reported": True, "reason": reason}


# ---------- traveller side ----------
def _mine(conn: Connection, conversation_id: UUID, user: dict) -> None:
    row = conn.execute("SELECT 1 FROM conversations WHERE id = %s AND traveller_id = %s", (conversation_id, user["id"])).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "conversation_not_found", "Conversation not found.")


def _one(conn: Connection, conversation_id: UUID) -> dict:
    return conn.execute(GUEST_LIST_SQL + " WHERE c.id = %s", (conversation_id,)).fetchone()


@router.get("", response_model=list[ConversationOut])
def my_conversations(user: User, conn: Conn) -> list[dict]:
    return conn.execute(
        GUEST_LIST_SQL
        + " WHERE c.traveller_id = %s AND last.body IS NOT NULL ORDER BY COALESCE(last.created_at, c.created_at) DESC LIMIT 200",
        (user["id"],),
    ).fetchall()


@router.post("", response_model=ConversationOut)
def start_conversation(body: StartConversationIn, user: User, conn: Conn) -> dict:
    biz = conn.execute("SELECT owner_id, status FROM businesses WHERE id = %s", (body.business_id,)).fetchone()
    if biz is None or biz["status"] != "verified":
        raise api_error(status.HTTP_404_NOT_FOUND, "business_not_found", "This place isn't on Romoa yet.")
    if biz["owner_id"] == user["id"]:
        raise api_error(status.HTTP_409_CONFLICT, "own_listing", "You can't message your own business.")
    return _one(conn, conversation_for(conn, user["id"], body.business_id))


@router.get("/{conversation_id}", response_model=ConversationOut)
def get_conversation(conversation_id: UUID, user: User, conn: Conn) -> dict:
    _mine(conn, conversation_id, user)
    return _one(conn, conversation_id)


@router.get("/{conversation_id}/messages", response_model=list[MessageOut])
def guest_messages(conversation_id: UUID, user: User, conn: Conn) -> list[dict]:
    _mine(conn, conversation_id, user)
    return messages_of(conn, conversation_id, True)


@router.post("/{conversation_id}/messages", response_model=list[MessageOut], status_code=status.HTTP_201_CREATED)
def guest_send(conversation_id: UUID, body: MessageIn, user: User, conn: Conn) -> list[dict]:
    _mine(conn, conversation_id, user)
    return send(conn, conversation_id, user["id"], True, body)


@router.put("/{conversation_id}/mute", response_model=ConversationOut)
def mute(conversation_id: UUID, body: MuteIn, user: User, conn: Conn) -> dict:
    _mine(conn, conversation_id, user)
    conn.execute("UPDATE conversations SET guest_muted = %s WHERE id = %s", (body.muted, conversation_id))
    return _one(conn, conversation_id)


@router.post("/{conversation_id}/report", status_code=status.HTTP_201_CREATED)
def report_place(conversation_id: UUID, body: ReportIn, user: User, conn: Conn) -> dict:
    _mine(conn, conversation_id, user)
    return report(conn, conversation_id, user["id"], True, body.reason)
