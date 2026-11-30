"""Traveller bookings: create, pay (test mode), cancel, view."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, status
from psycopg import Connection

from ..config import get_settings
from ..deps import Conn, User, VerifiedUser, api_error
from ..schemas import BookingDetail, BookingIn, BookingOut

router = APIRouter(prefix="/bookings", tags=["bookings"])

BOOKING_COLS = """bk.id, bk.ref, bk.status, bk.business_id, b.name AS business_name, bk.room_id,
  r.name AS room_name, bk.check_in, bk.check_out, bk.nights, bk.guests, bk.currency,
  bk.room_price_cents, bk.extras_cents, bk.total_cents, bk.refund_cents, bk.fee_cents,
  bk.payout_cents, bk.expires_at, bk.created_at"""
BOOKING_FROM = "FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN rooms r ON r.id = bk.room_id"


def booking_view(conn: Connection, booking_id: UUID) -> dict:
    return conn.execute(f"SELECT {BOOKING_COLS} {BOOKING_FROM} WHERE bk.id = %s", (booking_id,)).fetchone()


def booking_detail(conn: Connection, booking_id: UUID) -> dict:
    row = booking_view(conn, booking_id)
    row["extras"] = conn.execute(
        "SELECT extra_id, name, price_cents FROM booking_extras WHERE booking_id = %s ORDER BY name", (booking_id,)
    ).fetchall()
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
    return conn.execute(
        f"SELECT {BOOKING_COLS} {BOOKING_FROM} WHERE bk.traveller_id = %s ORDER BY bk.check_in DESC, bk.created_at DESC",
        (user["id"],),
    ).fetchall()


@router.get("/{booking_id}", response_model=BookingDetail)
def get_booking(booking_id: UUID, user: User, conn: Conn) -> dict:
    _own(conn, booking_id, user)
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
