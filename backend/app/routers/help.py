"""Help: travellers and businesses ask Romoa a question and get answers in the app (admins answer in admin_tools)."""

from __future__ import annotations

from fastapi import APIRouter, status
from psycopg import Connection

from ..deps import Conn, User, api_error
from ..schemas import HelpIn, HelpMessageIn, HelpTicketOut

router = APIRouter(prefix="/help", tags=["help"])

TICKET_COLS = """t.id, t.kind, t.subject, t.booking_ref, t.status, t.created_at, t.last_at, t.mode, t.topic, t.wants, t.urgent, t.photos,
  COALESCE((SELECT m.from_staff FROM help_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1), false) AS last_from_staff"""


def messages(conn: Connection, ticket_id: int, viewer_id) -> list[dict]:
    """Staff show as "Romoa · first name" to the person asking, and by full name to admins."""
    return conn.execute(
        """SELECT m.id, m.from_staff, m.body, m.created_at AS at, (m.sender_id = %s) IS TRUE AS mine,
                  CASE WHEN m.from_staff THEN 'Romoa · ' || split_part(COALESCE(u.full_name, 'Support'), ' ', 1)
                       ELSE COALESCE(u.full_name, 'Someone') END AS who
           FROM help_messages m LEFT JOIN users u ON u.id = m.sender_id WHERE m.ticket_id = %s ORDER BY m.id""",
        (viewer_id, ticket_id),
    ).fetchall()


def _ticket(conn: Connection, ticket_id: int, user: dict) -> dict:
    row = conn.execute(f"SELECT {TICKET_COLS} FROM help_tickets t WHERE t.id = %s AND t.user_id = %s", (ticket_id, user["id"])).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "ticket_not_found", "Question not found.")
    row["messages"] = messages(conn, ticket_id, user["id"])
    return row


@router.get("", response_model=list[HelpTicketOut])
def my_questions(user: User, conn: Conn) -> list[dict]:
    return conn.execute(
        f"SELECT {TICKET_COLS} FROM help_tickets t WHERE t.user_id = %s ORDER BY t.status = 'open' DESC, t.last_at DESC LIMIT 50",
        (user["id"],),
    ).fetchall()


@router.post("", response_model=HelpTicketOut, status_code=status.HTTP_201_CREATED)
def ask(body: HelpIn, user: User, conn: Conn) -> dict:
    recent = conn.execute(
        "SELECT count(*)::int AS n FROM help_tickets WHERE user_id = %s AND created_at > now() - interval '1 hour'", (user["id"],)
    ).fetchone()["n"]
    if recent >= 5:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_questions", "You asked a lot just now. We'll answer those first.")
    if body.booking_ref and body.mode == "complaint":
        # A complaint can only name a booking you made, or one at your own place (it can hold that booking's payout).
        mine = conn.execute(
            """SELECT 1 FROM bookings bk JOIN businesses b ON b.id = bk.business_id
               LEFT JOIN business_staff st ON st.owner_id = b.owner_id AND st.staff_id = %(u)s
               WHERE bk.ref = %(ref)s AND (bk.traveller_id = %(u)s OR b.owner_id = %(u)s OR st.staff_id IS NOT NULL)""",
            {"u": user["id"], "ref": body.booking_ref},
        ).fetchone()
        if mine is None:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "booking_not_found", "We couldn't find that booking on your account.")
    t = conn.execute(
        """INSERT INTO help_tickets (user_id, kind, subject, booking_ref, mode, topic, wants, urgent, photos)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        (user["id"], body.kind, body.subject, body.booking_ref, body.mode, body.topic, body.wants, body.urgent, body.photos),
    ).fetchone()
    conn.execute("INSERT INTO help_messages (ticket_id, sender_id, from_staff, body) VALUES (%s, %s, false, %s)", (t["id"], user["id"], body.body))
    return _ticket(conn, t["id"], user)


@router.get("/{ticket_id}", response_model=HelpTicketOut)
def question(ticket_id: int, user: User, conn: Conn) -> dict:
    return _ticket(conn, ticket_id, user)


@router.post("/{ticket_id}/messages", response_model=HelpTicketOut, status_code=status.HTTP_201_CREATED)
def add_message(ticket_id: int, body: HelpMessageIn, user: User, conn: Conn) -> dict:
    _ticket(conn, ticket_id, user)
    conn.execute("INSERT INTO help_messages (ticket_id, sender_id, from_staff, body) VALUES (%s, %s, false, %s)", (ticket_id, user["id"], body.body))
    # Writing again opens a solved question again.
    conn.execute("UPDATE help_tickets SET last_at = now(), status = 'open', solved_at = NULL WHERE id = %s", (ticket_id,))
    return _ticket(conn, ticket_id, user)
