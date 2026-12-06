"""Traveller bookings: create, pay (test mode), cancel, view."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, status
from psycopg import Connection

from ..config import get_settings
from ..deps import Conn, User, VerifiedUser, api_error
from ..schemas import BookingDetail, BookingIn, BookingOut, MessageIn, MessageOut

router = APIRouter(prefix="/bookings", tags=["bookings"])

BOOKING_COLS = """bk.id, bk.ref, bk.status, bk.business_id, b.name AS business_name, bk.room_id,
  r.name AS room_name, bk.check_in, bk.check_out, bk.nights, bk.guests, bk.currency,
  bk.room_price_cents, bk.extras_cents, bk.total_cents, bk.refund_cents, bk.fee_cents,
  bk.payout_cents, bk.expires_at, bk.created_at, bk.accepted_at, bk.answer_by, bk.decline_reason, bk.no_show"""
BOOKING_FROM = "FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN rooms r ON r.id = bk.room_id"


def booking_view(conn: Connection, booking_id: UUID) -> dict:
    return conn.execute(f"SELECT {BOOKING_COLS} {BOOKING_FROM} WHERE bk.id = %s", (booking_id,)).fetchone()


def booking_detail(conn: Connection, booking_id: UUID) -> dict:
    row = booking_view(conn, booking_id)
    row["extras"] = conn.execute(
        "SELECT extra_id, name, price_cents FROM booking_extras WHERE booking_id = %s ORDER BY name", (booking_id,)
    ).fetchall()
    extra = conn.execute(
        """SELECT bk.checkin_code,
                  (SELECT count(*) FROM messages m WHERE m.booking_id = bk.id AND NOT m.from_guest AND m.read_at IS NULL)::int AS unread
           FROM bookings bk WHERE bk.id = %s""",
        (booking_id,),
    ).fetchone()
    row["checkin_code"] = extra["checkin_code"] if row["status"] in ("held", "checked_in") else None
    row["unread"] = extra["unread"]
    row["events"] = conn.execute(
        "SELECT from_status, to_status, note, at FROM booking_events WHERE booking_id = %s ORDER BY id",
        (booking_id,),
    ).fetchall()
    return row


def _own(conn: Connection, booking_id: UUID, user: dict) -> None:
    if conn.execute("SELECT 1 FROM bookings WHERE id = %s AND traveller_id = %s", (booking_id, user["id"])).fetchone() is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "booking_not_found", "Booking not found.")


@router.post("", response_model=BookingDetail, status_code=status.HTTP_201_CREATED)
def create(body: BookingIn, user: VerifiedUser, conn: Conn) -> dict:
    bk = conn.execute(
        "SELECT id FROM create_booking(%s, %s, %s, %s, %s, %s::uuid[])",
        (user["id"], body.room_id, body.check_in, body.check_out, body.guests, body.extras),
    ).fetchone()
    return booking_detail(conn, bk["id"])


@router.get("", response_model=list[BookingOut])
def my_bookings(user: User, conn: Conn) -> list[dict]:
    conn.execute("SELECT expire_unanswered_bookings()")
    return conn.execute(
        f"SELECT {BOOKING_COLS} {BOOKING_FROM} WHERE bk.traveller_id = %s ORDER BY bk.check_in DESC, bk.created_at DESC",
        (user["id"],),
    ).fetchall()


@router.get("/{booking_id}", response_model=BookingDetail)
def get_booking(booking_id: UUID, user: User, conn: Conn) -> dict:
    _own(conn, booking_id, user)
    conn.execute("SELECT expire_unanswered_bookings()")
    return booking_detail(conn, booking_id)


@router.post("/{booking_id}/pay-test", response_model=BookingDetail)
def pay_test(booking_id: UUID, user: User, conn: Conn) -> dict:
    """Marks the booking as paid and held. Only works when test payments are switched on."""
    if not get_settings().allow_test_payments:
        raise api_error(status.HTTP_403_FORBIDDEN, "test_payments_off", "Test payments are switched off.")
    conn.execute("SELECT pay_booking_test(%s, %s)", (booking_id, user["id"]))
    return booking_detail(conn, booking_id)


@router.post("/{booking_id}/cancel", response_model=BookingDetail)
def cancel(booking_id: UUID, user: User, conn: Conn) -> dict:
    conn.execute("SELECT cancel_booking(%s, %s)", (booking_id, user["id"]))
    return booking_detail(conn, booking_id)


# ---------- messages with the business ----------
def thread(conn: Connection, booking_id: UUID, viewer_id: UUID, guest_side: bool) -> list[dict]:
    """All messages of a booking, oldest first; marks the other side's messages as read."""
    conn.execute(
        "UPDATE messages SET read_at = now() WHERE booking_id = %s AND from_guest = %s AND read_at IS NULL",
        (booking_id, not guest_side),
    )
    return conn.execute(
        """SELECT id, from_guest, (from_guest = %s) AS mine, body, lang, created_at
           FROM messages WHERE booking_id = %s ORDER BY id""",
        (guest_side, booking_id),
    ).fetchall()


def post_message(conn: Connection, booking_id: UUID, sender_id: UUID, guest_side: bool, body: MessageIn) -> list[dict]:
    recent = conn.execute(
        "SELECT count(*) AS n FROM messages WHERE sender_id = %s AND created_at > now() - interval '1 hour'", (sender_id,)
    ).fetchone()["n"]
    if recent >= 60:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_messages", "Please wait a little before sending more.")
    conn.execute(
        "INSERT INTO messages (booking_id, sender_id, from_guest, body, lang) VALUES (%s, %s, %s, %s, %s)",
        (booking_id, sender_id, guest_side, body.body, body.lang),
    )
    return thread(conn, booking_id, sender_id, guest_side)


@router.get("/{booking_id}/messages", response_model=list[MessageOut])
def guest_messages(booking_id: UUID, user: User, conn: Conn) -> list[dict]:
    _own(conn, booking_id, user)
    return thread(conn, booking_id, user["id"], True)


@router.post("/{booking_id}/messages", response_model=list[MessageOut], status_code=status.HTTP_201_CREATED)
def guest_send(booking_id: UUID, body: MessageIn, user: User, conn: Conn) -> list[dict]:
    _own(conn, booking_id, user)
    return post_message(conn, booking_id, user["id"], True, body)
