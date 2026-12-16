"""Disputes from the traveller and business side, and photo uploads used by disputes and help.

A traveller opens a dispute on a paid booking when something went wrong. The place answers. Romoa holds the
place's payout for that booking until an admin decides (see admin_tools).
"""

from __future__ import annotations

from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, status
from psycopg import Connection

from ..deps import Conn, VerifiedUser, api_error
from ..mailer import send_notice
from ..schemas import DisputeAnswerIn, DisputeIn, DisputeOut, PhotoUploadIn, UploadOut
from .business import TeamUser, _own_booking, _save_upload

router = APIRouter(tags=["disputes"])

REASONS = {
    "not_as_shown": "Not as shown",
    "dirty": "Not clean",
    "unsafe": "Didn't feel safe",
    "closed": "Place was closed or didn't show up",
    "charged_more": "Asked to pay more",
    "other": "Something else",
}

DISPUTE_COLS = """dp.id, dp.status, dp.reason, dp.ask, dp.ask_cents, dp.guest_text, dp.guest_photos, dp.place_text,
  dp.place_offer_cents, dp.place_photos, dp.outcome, dp.refund_cents, dp.decision_note, bk.currency, bk.total_cents,
  dp.created_at, dp.answered_at, dp.decided_at"""


def _dispute(conn: Connection, booking_id: UUID) -> dict | None:
    return conn.execute(
        f"SELECT {DISPUTE_COLS} FROM disputes dp JOIN bookings bk ON bk.id = dp.booking_id WHERE dp.booking_id = %s", (booking_id,)
    ).fetchone()


@router.post("/me/photo-upload", response_model=UploadOut, status_code=status.HTTP_201_CREATED)
def upload_photo(body: PhotoUploadIn, _: VerifiedUser) -> dict:
    """Upload one photo and get back its path, to attach to a dispute."""
    return {"url": f"/media/{_save_upload(body)}"}


# ---------- traveller ----------
@router.get("/bookings/{booking_id}/dispute", response_model=DisputeOut | None)
def my_dispute(booking_id: UUID, user: VerifiedUser, conn: Conn) -> dict | None:
    _own_trip_booking(conn, booking_id, user)
    return _dispute(conn, booking_id)


def _own_trip_booking(conn: Connection, booking_id: UUID, user: dict) -> dict:
    row = conn.execute(
        """SELECT bk.id, bk.ref, bk.status, bk.total_cents, bk.refund_cents, bk.check_out, bk.currency, b.id AS business_id, b.name
           FROM bookings bk JOIN businesses b ON b.id = bk.business_id WHERE bk.id = %s AND bk.traveller_id = %s""",
        (booking_id, user["id"]),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "booking_not_found", "Booking not found.")
    return row


@router.post("/bookings/{booking_id}/dispute", response_model=DisputeOut, status_code=status.HTTP_201_CREATED)
def open_dispute(booking_id: UUID, body: DisputeIn, user: VerifiedUser, conn: Conn) -> dict:
    bk = _own_trip_booking(conn, booking_id, user)
    if bk["status"] not in ("held", "checked_in", "completed"):
        raise api_error(status.HTTP_409_CONFLICT, "invalid_state", "You can only report a problem with a paid booking.")
    if bk["status"] == "completed" and bk["check_out"] < date.today() - timedelta(days=14):
        raise api_error(status.HTTP_409_CONFLICT, "too_late", "Problems can be reported up to 14 days after your stay.")
    left = bk["total_cents"] - bk["refund_cents"]
    if left <= 0:
        raise api_error(status.HTTP_409_CONFLICT, "invalid_state", "This booking was already refunded.")
    if body.ask == "part" and (body.ask_cents is None or body.ask_cents > left):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_amount", "Choose an amount up to what you paid.")
    if _dispute(conn, booking_id):
        raise api_error(status.HTTP_409_CONFLICT, "already_exists", "You already reported a problem with this booking.")
    conn.execute(
        """INSERT INTO disputes (booking_id, opened_by, reason, ask, ask_cents, guest_text, guest_photos)
           VALUES (%s, %s, %s, %s, %s, %s, %s)""",
        (booking_id, user["id"], body.reason, body.ask, body.ask_cents if body.ask == "part" else None, body.text, body.photos),
    )
    conn.execute(
        "SELECT romoa_log(%s, %s::booking_status, %s::booking_status, %s, %s)",
        (booking_id, bk["status"], bk["status"], user["id"], f"Guest reported a problem: {REASONS[body.reason]}"),
    )
    owner = conn.execute(
        "SELECT u.email, u.full_name FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = %s", (bk["business_id"],)
    ).fetchone()
    if owner:
        send_notice(
            owner["email"],
            owner["full_name"],
            f"A guest reported a problem · {bk['ref']}",
            f"A guest reported a problem with booking {bk['ref']} at {bk['name']}: {REASONS[body.reason]}.\n\n"
            "Open Romoa, go to Bookings and tell us your side. Romoa holds the payout for this booking until it is settled.",
        )
    return _dispute(conn, booking_id)


# ---------- business ----------
@router.get("/business/bookings/{booking_id}/dispute", response_model=DisputeOut | None)
def place_dispute(booking_id: UUID, user: TeamUser, conn: Conn) -> dict | None:
    _own_booking(conn, booking_id, user["owner_id"])
    return _dispute(conn, booking_id)


@router.post("/business/bookings/{booking_id}/dispute/answer", response_model=DisputeOut)
def answer_dispute(booking_id: UUID, body: DisputeAnswerIn, user: TeamUser, conn: Conn) -> dict:
    _own_booking(conn, booking_id, user["owner_id"])
    d = _dispute(conn, booking_id)
    if d is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "dispute_not_found", "There is no problem reported on this booking.")
    if d["status"] not in ("open", "answered"):
        raise api_error(status.HTTP_409_CONFLICT, "invalid_state", "Romoa already decided this one.")
    if body.offer_cents is not None and body.offer_cents > d["total_cents"]:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_amount", "The offer can't be more than the guest paid.")
    conn.execute(
        """UPDATE disputes SET place_text = %s, place_offer_cents = %s, place_photos = %s, status = 'answered', answered_at = now()
           WHERE booking_id = %s""",
        (body.text, body.offer_cents, body.photos, booking_id),
    )
    return _dispute(conn, booking_id)
