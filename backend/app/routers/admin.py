"""Romoa admin: review listings, refunds, platform fee, background jobs."""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from ..deps import AdminUser, Conn
from ..schemas import AdminListingOut, BookingDetail, ExpiredOut, FeeIn, FeeOut, ListingOut, ListingStatus, RefundIn, VerifyIn
from .bookings import booking_detail
from .business import LISTING_COLS, LISTING_FROM, _listing

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/listings", response_model=list[AdminListingOut])
def listings(
    _: AdminUser,
    conn: Conn,
    status: Annotated[ListingStatus, Query()] = "pending_review",
) -> list[dict]:
    return conn.execute(
        f"""SELECT {LISTING_COLS}, u.email AS owner_email, u.full_name AS owner_name
            {LISTING_FROM} JOIN users u ON u.id = b.owner_id
            WHERE b.status = %s ORDER BY b.submitted_at NULLS LAST, b.created_at""",
        (status,),
    ).fetchall()


@router.post("/listings/{listing_id}/verify", response_model=ListingOut)
def verify(listing_id: UUID, body: VerifyIn, admin: AdminUser, conn: Conn) -> dict:
    conn.execute("SELECT verify_listing(%s, %s, %s)", (listing_id, admin["id"], body.needs_checked))
    return _listing(conn, listing_id)


@router.post("/listings/{listing_id}/suspend", response_model=ListingOut)
def suspend(listing_id: UUID, admin: AdminUser, conn: Conn) -> dict:
    conn.execute("SELECT suspend_listing(%s, %s)", (listing_id, admin["id"]))
    return _listing(conn, listing_id)


@router.post("/bookings/{booking_id}/refund", response_model=BookingDetail)
def refund(booking_id: UUID, body: RefundIn, admin: AdminUser, conn: Conn) -> dict:
    conn.execute("SELECT admin_refund_booking(%s, %s, %s)", (booking_id, admin["id"], body.note))
    return booking_detail(conn, booking_id)


@router.get("/settings/fee", response_model=FeeOut)
def get_fee(_: AdminUser, conn: Conn) -> FeeOut:
    row = conn.execute("SELECT (value #>> '{}')::int AS bps FROM settings WHERE key = 'platform_fee_bps'").fetchone()
    bps = row["bps"] if row else 1000
    return FeeOut(bps=bps, percent=bps / 100)


@router.put("/settings/fee", response_model=FeeOut)
def set_fee(body: FeeIn, _: AdminUser, conn: Conn) -> FeeOut:
    conn.execute(
        """INSERT INTO settings (key, value) VALUES ('platform_fee_bps', to_jsonb(%s::int))
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value""",
        (body.bps,),
    )
    return FeeOut(bps=body.bps, percent=body.bps / 100)


@router.post("/jobs/expire-pending", response_model=ExpiredOut)
def expire_pending(_: AdminUser, conn: Conn) -> ExpiredOut:
    """Expire unpaid bookings whose 15-minute hold ran out. A scheduler calls this every few minutes."""
    row = conn.execute("SELECT expire_pending_bookings() AS n").fetchone()
    return ExpiredOut(expired=row["n"])
