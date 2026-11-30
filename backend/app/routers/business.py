"""Business side: build a listing (details, photos, rooms, extras), submit it, and manage guests."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Response, status
from psycopg import Connection

from ..deps import BusinessUser, Conn, api_error
from ..schemas import (
    ExtraIn,
    ExtraOut,
    ExtraUpdate,
    GuestBookingOut,
    ListingCreate,
    ListingOut,
    ListingUpdate,
    PhotoIn,
    PhotoOut,
    RoomIn,
    RoomOut,
    RoomUpdate,
    StayDetail,
)
from .bookings import BOOKING_COLS, BOOKING_FROM, booking_view
from .stays import load_stay

router = APIRouter(prefix="/business", tags=["business"])

LISTING_COLS = """b.id, b.kind, b.name, b.status, d.slug AS destination_slug, b.needs_verified,
  b.created_at, b.submitted_at, b.verified_at"""
LISTING_FROM = "FROM businesses b LEFT JOIN destinations d ON d.id = b.destination_id"


def _listing(conn: Connection, listing_id: UUID) -> dict:
    return conn.execute(f"SELECT {LISTING_COLS} {LISTING_FROM} WHERE b.id = %s", (listing_id,)).fetchone()


def _own_listing(conn: Connection, listing_id: UUID, user: dict) -> None:
    """404 unless the caller owns the listing (admins may manage any listing)."""
    row = conn.execute("SELECT owner_id FROM businesses WHERE id = %s", (listing_id,)).fetchone()
    if row is None or (row["owner_id"] != user["id"] and user["role"] != "admin"):
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", "Listing not found.")


def _destination_id(conn: Connection, slug: str) -> int:
    row = conn.execute("SELECT id FROM destinations WHERE slug = %s", (slug,)).fetchone()
    if row is None:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "destination_not_found", "Unknown destination.")
    return row["id"]


def _apply(conn: Connection, table: str, row_id: UUID, changes: dict, parent: UUID) -> dict | None:
    sets = ", ".join(f"{k} = %({k})s" for k in changes)
    return conn.execute(
        f"UPDATE {table} SET {sets} WHERE id = %(row_id)s AND business_id = %(parent)s RETURNING *",
        {**changes, "row_id": row_id, "parent": parent},
    ).fetchone()


# ---------- listings ----------
@router.get("/listings", response_model=list[ListingOut])
def my_listings(user: BusinessUser, conn: Conn) -> list[dict]:
    return conn.execute(f"SELECT {LISTING_COLS} {LISTING_FROM} WHERE b.owner_id = %s ORDER BY b.created_at DESC", (user["id"],)).fetchall()


@router.post("/listings", response_model=ListingOut, status_code=status.HTTP_201_CREATED)
def create_listing(body: ListingCreate, user: BusinessUser, conn: Conn) -> dict:
    dest = _destination_id(conn, body.destination_slug) if body.destination_slug else None
    row = conn.execute(
        "INSERT INTO businesses (owner_id, kind, name, destination_id) VALUES (%s, %s, %s, %s) RETURNING id",
        (user["id"], body.kind, body.name, dest),
    ).fetchone()
    return _listing(conn, row["id"])


@router.get("/listings/{listing_id}", response_model=StayDetail)
def get_listing(listing_id: UUID, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    return load_stay(conn, listing_id, [], include_inactive=True)


@router.patch("/listings/{listing_id}", response_model=StayDetail)
def update_listing(listing_id: UUID, body: ListingUpdate, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    if "destination_slug" in changes:
        changes["destination_id"] = _destination_id(conn, changes.pop("destination_slug"))
    if "currency" in changes:
        has_bookings = conn.execute("SELECT 1 FROM bookings WHERE business_id = %s LIMIT 1", (listing_id,)).fetchone()
        if has_bookings:
            raise api_error(status.HTTP_409_CONFLICT, "currency_locked", "Currency cannot change after the first booking.")
    if changes:
        sets = ", ".join(f"{k} = %({k})s" for k in changes)
        conn.execute(f"UPDATE businesses SET {sets} WHERE id = %(id)s", {**changes, "id": listing_id})
    return load_stay(conn, listing_id, [], include_inactive=True)


@router.post("/listings/{listing_id}/submit", response_model=ListingOut)
def submit_listing(listing_id: UUID, user: BusinessUser, conn: Conn) -> dict:
    conn.execute("SELECT submit_listing(%s, %s)", (listing_id, user["id"]))
    return _listing(conn, listing_id)


# ---------- photos ----------
@router.post("/listings/{listing_id}/photos", response_model=PhotoOut, status_code=status.HTTP_201_CREATED)
def add_photo(listing_id: UUID, body: PhotoIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    count = conn.execute("SELECT count(*) AS n FROM business_photos WHERE business_id = %s", (listing_id,)).fetchone()
    if count["n"] >= 30:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "too_many_photos", "A listing can have up to 30 photos.")
    return conn.execute(
        "INSERT INTO business_photos (business_id, url, position) VALUES (%s, %s, %s) RETURNING id, url, position",
        (listing_id, body.url, body.position),
    ).fetchone()


@router.delete("/listings/{listing_id}/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_photo(listing_id: UUID, photo_id: int, user: BusinessUser, conn: Conn) -> Response:
    _own_listing(conn, listing_id, user)
    gone = conn.execute("DELETE FROM business_photos WHERE id = %s AND business_id = %s RETURNING id", (photo_id, listing_id)).fetchone()
    if gone is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "photo_not_found", "Photo not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- rooms ----------
@router.post("/listings/{listing_id}/rooms", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
def add_room(listing_id: UUID, body: RoomIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    return conn.execute(
        """INSERT INTO rooms (business_id, name, description, sleeps, units, price_cents)
           VALUES (%s, %s, %s, %s, %s, %s)
           RETURNING id, name, description, sleeps, units, price_cents, is_active""",
        (listing_id, body.name, body.description, body.sleeps, body.units, body.price_cents),
    ).fetchone()


@router.patch("/listings/{listing_id}/rooms/{room_id}", response_model=RoomOut)
def update_room(listing_id: UUID, room_id: UUID, body: RoomUpdate, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    row = (
        _apply(conn, "rooms", room_id, changes, listing_id)
        if changes
        else conn.execute("SELECT * FROM rooms WHERE id = %s AND business_id = %s", (room_id, listing_id)).fetchone()
    )
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "room_not_found", "Room not found.")
    return row


# ---------- extras ----------
@router.post("/listings/{listing_id}/extras", response_model=ExtraOut, status_code=status.HTTP_201_CREATED)
def add_extra(listing_id: UUID, body: ExtraIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    return conn.execute(
        "INSERT INTO extras (business_id, name, price_cents) VALUES (%s, %s, %s) RETURNING id, name, price_cents, is_active",
        (listing_id, body.name, body.price_cents),
    ).fetchone()


@router.patch("/listings/{listing_id}/extras/{extra_id}", response_model=ExtraOut)
def update_extra(listing_id: UUID, extra_id: UUID, body: ExtraUpdate, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    row = (
        _apply(conn, "extras", extra_id, changes, listing_id)
        if changes
        else conn.execute("SELECT * FROM extras WHERE id = %s AND business_id = %s", (extra_id, listing_id)).fetchone()
    )
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "extra_not_found", "Extra not found.")
    return row


# ---------- guests ----------
@router.get("/bookings", response_model=list[GuestBookingOut])
def guest_bookings(user: BusinessUser, conn: Conn) -> list[dict]:
    return conn.execute(
        f"""SELECT {BOOKING_COLS}, u.full_name AS guest_name, u.phone AS guest_phone
            {BOOKING_FROM} JOIN users u ON u.id = bk.traveller_id
            WHERE b.owner_id = %s AND bk.status IN ('held', 'checked_in', 'completed', 'cancelled', 'refunded')
            ORDER BY bk.check_in, bk.created_at""",
        (user["id"],),
    ).fetchall()


def _guest_view(conn: Connection, booking_id: UUID) -> dict:
    row = booking_view(conn, booking_id)
    guest = conn.execute(
        "SELECT u.full_name, u.phone FROM bookings bk JOIN users u ON u.id = bk.traveller_id WHERE bk.id = %s",
        (booking_id,),
    ).fetchone()
    return {**row, "guest_name": guest["full_name"], "guest_phone": guest["phone"]}


@router.post("/bookings/{booking_id}/check-in", response_model=GuestBookingOut)
def check_in(booking_id: UUID, user: BusinessUser, conn: Conn) -> dict:
    conn.execute("SELECT check_in_booking(%s, %s)", (booking_id, user["id"]))
    return _guest_view(conn, booking_id)


@router.post("/bookings/{booking_id}/complete", response_model=GuestBookingOut)
def complete(booking_id: UUID, user: BusinessUser, conn: Conn) -> dict:
    conn.execute("SELECT complete_booking(%s, %s)", (booking_id, user["id"]))
    return _guest_view(conn, booking_id)
