"""Business side: build a listing (details, photos, rooms, extras), submit it, and manage guests."""

from __future__ import annotations

import base64
import binascii
import csv
import io
import secrets
from datetime import date, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from psycopg import Connection
from psycopg.types.json import Jsonb

from ..deps import BusinessUser, Conn, User, api_error
from ..schemas import (
    BizReviewOut,
    BizThreadOut,
    BusinessMe,
    CheckInIn,
    ClosedIn,
    DashboardOut,
    DeclineIn,
    DocumentIn,
    EarningsOut,
    ExtraIn,
    ExtraOut,
    ExtraUpdate,
    GuestBookingOut,
    ListingCreate,
    ListingOut,
    ListingUpdate,
    MessageIn,
    MessageOut,
    PayoutIn,
    PayoutOut,
    PhotoIn,
    PhotoOut,
    PhotoUploadIn,
    ReplyIn,
    ReportIn,
    RoomIn,
    RoomOut,
    RoomPhotoRemove,
    RoomUpdate,
    StartIn,
    StayDetail,
    TeamIn,
    TeamMember,
)
from .bookings import BOOKING_COLS, BOOKING_FROM
from .conversations import CONTEXT_SQL, LATEST_BOOKING, TAG_SQL, conversation_for, messages_of, report, send
from .memories import _EXT, _MAGIC, MAX_BYTES, media_dir
from .stays import load_stay

router = APIRouter(prefix="/business", tags=["business"])

LISTING_COLS = """b.id, b.kind, b.name, b.status, d.slug AS destination_slug, b.needs_verified, b.review_note,
  b.created_at, b.submitted_at, b.verified_at, b.paused,
  (SELECT p.url FROM business_photos p WHERE p.business_id = b.id ORDER BY p.position, p.id LIMIT 1) AS cover,
  (SELECT count(*) FROM bookings bk WHERE bk.business_id = b.id AND bk.status IN ('held', 'checked_in', 'completed')
     AND date_trunc('month', bk.check_in) = date_trunc('month', current_date))::int AS bookings_month"""
LISTING_FROM = "FROM businesses b LEFT JOIN destinations d ON d.id = b.destination_id"


def _listing(conn: Connection, listing_id: UUID) -> dict:
    return conn.execute(f"SELECT {LISTING_COLS} {LISTING_FROM} WHERE b.id = %s", (listing_id,)).fetchone()


def _own_listing(conn: Connection, listing_id: UUID, user: dict) -> None:
    """404 unless the caller owns the listing (admins may manage any listing)."""
    row = conn.execute("SELECT owner_id FROM businesses WHERE id = %s", (listing_id,)).fetchone()
    if row is None or (row["owner_id"] != user["id"] and user["role"] != "admin"):
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", "Listing not found.")


def _destination_id(conn: Connection, slug: str) -> int:
    row = conn.execute("SELECT id FROM destinations WHERE slug = %s AND status <> 'draft'", (slug,)).fetchone()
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
    return conn.execute(
        f"SELECT {LISTING_COLS} {LISTING_FROM} WHERE b.owner_id = %s ORDER BY bookings_month DESC, romoa_is_stay(b.kind) DESC, b.name",
        (user["id"],),
    ).fetchall()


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
    changes = {k: v for k, v in body.model_dump(exclude_unset=True, mode="json").items() if v is not None}
    for key in ("hours", "rules"):
        if key in changes:
            changes[key] = Jsonb(changes[key])
    for key in ("amenities", "languages"):
        if key in changes:
            changes[key] = list(dict.fromkeys(changes[key]))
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
    row = conn.execute("SELECT destination_id FROM businesses WHERE id = %s", (listing_id,)).fetchone()
    if row is not None and row["destination_id"] is None:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "listing_incomplete", "Pick the city your business is in.")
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
        """INSERT INTO rooms (business_id, name, description, sleeps, units, price_cents, needs)
           SELECT b.id, %s, %s, %s, %s, %s, b.needs_supported FROM businesses b WHERE b.id = %s
           RETURNING id, name, description, sleeps, units, price_cents, is_active, photos, amenities, needs""",
        (body.name, body.description, body.sleeps, body.units, body.price_cents, listing_id),
    ).fetchone()


@router.patch("/listings/{listing_id}/rooms/{room_id}", response_model=RoomOut)
def update_room(listing_id: UUID, room_id: UUID, body: RoomUpdate, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    old = _room(conn, listing_id, room_id)
    changes = {k: v for k, v in body.model_dump(exclude_unset=True, mode="json").items() if v is not None}
    for key in ("amenities", "needs"):
        if key in changes:
            changes[key] = list(dict.fromkeys(changes[key]))
    if not changes:
        return old
    row = _apply(conn, "rooms", room_id, changes, listing_id)
    if "needs" in changes:
        _share_room_needs(conn, listing_id, set(old["needs"]), set(row["needs"]))
    return row


def _room(conn: Connection, listing_id: UUID, room_id: UUID) -> dict:
    row = conn.execute("SELECT * FROM rooms WHERE id = %s AND business_id = %s FOR UPDATE", (room_id, listing_id)).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "room_not_found", "Room not found.")
    return row


def _share_room_needs(conn: Connection, listing_id: UUID, before: set[str], after: set[str]) -> None:
    """Travellers search stays by need, so the stay lists every need a room meets, and drops one when no room meets it any more."""
    others = {
        r["n"]
        for r in conn.execute("SELECT DISTINCT unnest(needs) AS n FROM rooms WHERE business_id = %s AND is_active", (listing_id,)).fetchall()
    }
    stay = conn.execute("SELECT needs_supported FROM businesses WHERE id = %s FOR UPDATE", (listing_id,)).fetchone()["needs_supported"]
    gone = (before - after) - others
    needs = [n for n in stay if n not in gone] + sorted(after - before - set(stay))
    if needs != stay:
        conn.execute("UPDATE businesses SET needs_supported = %s WHERE id = %s", (needs, listing_id))


@router.post("/listings/{listing_id}/rooms/{room_id}/photo-upload", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
def upload_room_photo(listing_id: UUID, room_id: UUID, body: PhotoUploadIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    if len(_room(conn, listing_id, room_id)["photos"]) >= 12:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "too_many_photos", "A room can have up to 12 photos.")
    name = _save_upload(body)
    return conn.execute("UPDATE rooms SET photos = array_append(photos, %s) WHERE id = %s RETURNING *", (f"/media/{name}", room_id)).fetchone()


@router.post("/listings/{listing_id}/rooms/{room_id}/photo-remove", response_model=RoomOut)
def remove_room_photo(listing_id: UUID, room_id: UUID, body: RoomPhotoRemove, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    if body.url not in _room(conn, listing_id, room_id)["photos"]:
        raise api_error(status.HTTP_404_NOT_FOUND, "photo_not_found", "Photo not found.")
    return conn.execute("UPDATE rooms SET photos = array_remove(photos, %s) WHERE id = %s RETURNING *", (body.url, room_id)).fetchone()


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
    changes = {k: v for k, v in body.model_dump(exclude_unset=True, mode="json").items() if v is not None}
    for key in ("hours", "rules"):
        if key in changes:
            changes[key] = Jsonb(changes[key])
    for key in ("amenities", "languages"):
        if key in changes:
            changes[key] = list(dict.fromkeys(changes[key]))
    row = (
        _apply(conn, "extras", extra_id, changes, listing_id)
        if changes
        else conn.execute("SELECT * FROM extras WHERE id = %s AND business_id = %s", (extra_id, listing_id)).fetchone()
    )
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "extra_not_found", "Extra not found.")
    return row


# ---------- who runs the business: the owner, or staff they added ----------
def _scope(conn: Connection, user: dict) -> tuple[UUID, bool]:
    """(owner id, is the caller the owner). Staff act for the owner who added them."""
    if user["role"] in ("business", "admin"):
        return user["id"], True
    row = conn.execute("SELECT owner_id FROM business_staff WHERE staff_id = %s", (user["id"],)).fetchone()
    if row is None:
        raise api_error(status.HTTP_403_FORBIDDEN, "not_business", "This is for businesses on Romoa.")
    return row["owner_id"], False


def team_scope(user: User, conn: Conn) -> dict:
    owner, is_owner = _scope(conn, user)
    return {**user, "owner_id": owner, "is_owner": is_owner}


TeamUser = Annotated[dict, Depends(team_scope)]


def _owner_only(user: dict) -> None:
    if not user["is_owner"]:
        raise api_error(status.HTTP_403_FORBIDDEN, "owner_only", "Only the owner can see this.")


def _save_upload(body: PhotoUploadIn) -> str:
    try:
        raw = base64.b64decode(body.data, validate=True)
    except (binascii.Error, ValueError):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_photo", "That photo could not be read.") from None
    if len(raw) > MAX_BYTES:
        raise api_error(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "photo_too_large", "Photos can be up to 6 MB.")
    if not raw.startswith(_MAGIC[body.content_type]) or (body.content_type == "image/webp" and raw[8:12] != b"WEBP"):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_photo", "That file is not a JPEG, PNG or WebP photo.")
    name = f"{secrets.token_urlsafe(24)}.{_EXT[body.content_type]}"
    (media_dir() / name).write_bytes(raw)
    return name


@router.get("/me", response_model=BusinessMe)
def business_me(user: TeamUser, conn: Conn) -> dict:
    owner = conn.execute("SELECT full_name FROM users WHERE id = %s", (user["owner_id"],)).fetchone()
    first = conn.execute(
        """SELECT b.name, count(*) OVER () AS n FROM businesses b WHERE b.owner_id = %s
           ORDER BY (SELECT count(*) FROM bookings bk WHERE bk.business_id = b.id) DESC, romoa_is_stay(b.kind) DESC, b.created_at
           LIMIT 1""",
        (user["owner_id"],),
    ).fetchone()
    return {
        "is_owner": user["is_owner"],
        "owner_name": owner["full_name"],
        "business_name": first["name"] if first else owner["full_name"],
        "listings": first["n"] if first else 0,
    }


# ---------- start: a traveller becomes a business ----------
@router.post("/start", response_model=ListingOut, status_code=status.HTTP_201_CREATED)
def start_business(body: StartIn, user: User, conn: Conn) -> dict:
    if conn.execute("SELECT 1 FROM business_staff WHERE staff_id = %s", (user["id"],)).fetchone():
        raise api_error(status.HTTP_409_CONFLICT, "already_staff", "You are on another business's team. Leave it first.")
    if user["role"] == "traveller":
        conn.execute("UPDATE users SET role = 'business' WHERE id = %s", (user["id"],))
    dest = _destination_id(conn, body.destination_slug)
    lat_lng = conn.execute("SELECT lat, lng FROM destinations WHERE id = %s", (dest,)).fetchone()
    row = conn.execute(
        """INSERT INTO businesses (owner_id, kind, name, destination_id, address, phone, about, lat, lng)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        (user["id"], body.kind, body.name, dest, body.address, body.phone, body.about, lat_lng["lat"], lat_lng["lng"]),
    ).fetchone()
    # Extras the stay offers (airport pickup, spa, tours...), each named once.
    seen: set[str] = set()
    for extra in body.extras:
        key = extra.name.lower()
        if key in seen:
            continue
        seen.add(key)
        conn.execute("INSERT INTO extras (business_id, name, price_cents) VALUES (%s, %s, %s)", (row["id"], extra.name, extra.price_cents))
    return _listing(conn, row["id"])


@router.post("/documents", status_code=status.HTTP_201_CREATED)
def upload_document(body: DocumentIn, user: BusinessUser, conn: Conn) -> dict:
    name = _save_upload(body)
    conn.execute(
        """INSERT INTO business_documents (owner_id, kind, path) VALUES (%s, %s, %s)
           ON CONFLICT (owner_id, kind) DO UPDATE SET path = EXCLUDED.path, created_at = now()""",
        (user["id"], body.kind, name),
    )
    return {"kind": body.kind, "received": True}


@router.get("/documents")
def my_documents(user: BusinessUser, conn: Conn) -> list[str]:
    return [r["kind"] for r in conn.execute("SELECT kind FROM business_documents WHERE owner_id = %s", (user["id"],)).fetchall()]


def _mask(payout: dict) -> dict:
    account = payout.get("account", "")
    if not account:
        return {"method": None, "masked": ""}
    method = payout.get("method")
    if method == "paypal":
        name, _, domain = account.partition("@")
        return {"method": method, "masked": f"PayPal · {name[:1]}•••@{domain}"}
    label = {"bank": "Bank account", "card": "Debit card", "mobile": "Mobile money"}.get(method, "Bank account")
    tail = "".join(ch for ch in account if ch.isalnum())[-4:]
    return {"method": method if method in ("bank", "card", "mobile") else "bank", "masked": f"{label} · •••• {tail}"}


@router.get("/payout", response_model=PayoutOut)
def get_payout(user: BusinessUser, conn: Conn) -> dict:
    return _mask(conn.execute("SELECT payout FROM users WHERE id = %s", (user["id"],)).fetchone()["payout"])


@router.put("/payout", response_model=PayoutOut)
def set_payout(body: PayoutIn, user: BusinessUser, conn: Conn) -> dict:
    payout = {"method": body.method, "account": body.account}
    conn.execute("UPDATE users SET payout = %s WHERE id = %s", (Jsonb(payout), user["id"]))
    return _mask(payout)


# ---------- listing extras: uploaded photos and closed days ----------
@router.post("/listings/{listing_id}/photo-upload", response_model=PhotoOut, status_code=status.HTTP_201_CREATED)
def upload_listing_photo(listing_id: UUID, body: PhotoUploadIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    count = conn.execute(
        "SELECT count(*) AS n, COALESCE(max(position), -1) AS last FROM business_photos WHERE business_id = %s", (listing_id,)
    ).fetchone()
    if count["n"] >= 30:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "too_many_photos", "A listing can have up to 30 photos.")
    name = _save_upload(body)
    return conn.execute(
        "INSERT INTO business_photos (business_id, url, position) VALUES (%s, %s, %s) RETURNING id, url, position",
        (listing_id, f"/media/{name}", count["last"] + 1),
    ).fetchone()


@router.post("/listings/{listing_id}/logo", response_model=StayDetail)
def upload_logo(listing_id: UUID, body: PhotoUploadIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    name = _save_upload(body)
    conn.execute("UPDATE businesses SET logo_url = %s WHERE id = %s", (f"/media/{name}", listing_id))
    return load_stay(conn, listing_id, [], include_inactive=True)


@router.get("/listings/{listing_id}/savers")
def savers(listing_id: UUID, user: BusinessUser, conn: Conn) -> dict:
    """How many travellers saved this stay: they get its updates."""
    _own_listing(conn, listing_id, user)
    return conn.execute("SELECT count(*)::int AS count FROM saved_businesses WHERE business_id = %s", (listing_id,)).fetchone()


@router.get("/listings/{listing_id}/closed")
def closed_days(listing_id: UUID, user: BusinessUser, conn: Conn) -> list[date]:
    _own_listing(conn, listing_id, user)
    rows = conn.execute(
        "SELECT day FROM business_closed WHERE business_id = %s AND day >= current_date ORDER BY day", (listing_id,)
    ).fetchall()
    return [r["day"] for r in rows]


@router.put("/listings/{listing_id}/closed")
def set_closed(listing_id: UUID, body: ClosedIn, user: BusinessUser, conn: Conn) -> list[date]:
    _own_listing(conn, listing_id, user)
    if body.closed:
        conn.execute("INSERT INTO business_closed (business_id, day) VALUES (%s, %s) ON CONFLICT DO NOTHING", (listing_id, body.day))
    else:
        conn.execute("DELETE FROM business_closed WHERE business_id = %s AND day = %s", (listing_id, body.day))
    return closed_days(listing_id, user, conn)


# ---------- guests and bookings ----------
GUEST_COLS = f"""{BOOKING_COLS}, u.full_name AS guest_name, u.phone AS guest_phone, u.needs AS guest_needs,
  b.kind AS listing_kind,
  (SELECT count(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id
   WHERE c.traveller_id = bk.traveller_id AND c.business_id = bk.business_id AND m.from_guest AND m.read_at IS NULL)::int AS unread,
  COALESCE((SELECT m.body FROM messages m JOIN conversations c ON c.id = m.conversation_id
            WHERE c.traveller_id = bk.traveller_id AND c.business_id = bk.business_id ORDER BY m.id DESC LIMIT 1), '') AS last_message,
  (SELECT m.created_at FROM messages m JOIN conversations c ON c.id = m.conversation_id
   WHERE c.traveller_id = bk.traveller_id AND c.business_id = bk.business_id ORDER BY m.id DESC LIMIT 1) AS last_message_at,
  (SELECT dp.status FROM disputes dp WHERE dp.booking_id = bk.id) AS dispute_status,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('name', be.name, 'price_cents', be.price_cents) ORDER BY be.name)
            FROM booking_extras be WHERE be.booking_id = bk.id), '[]'::jsonb) AS extras,
  b.check_in_time, b.check_out_time, (u.email_verified_at IS NOT NULL) AS guest_verified,
  (SELECT count(*) FROM bookings g WHERE g.traveller_id = bk.traveller_id AND g.status = 'completed')::int AS guest_trips"""
GUEST_FROM = f"{BOOKING_FROM} JOIN users u ON u.id = bk.traveller_id"


def _guest_view(conn: Connection, booking_id: UUID) -> dict:
    return conn.execute(f"SELECT {GUEST_COLS} {GUEST_FROM} WHERE bk.id = %s", (booking_id,)).fetchone()


def _own_booking(conn: Connection, booking_id: UUID, owner_id: UUID) -> None:
    row = conn.execute(
        "SELECT 1 FROM bookings bk JOIN businesses b ON b.id = bk.business_id WHERE bk.id = %s AND b.owner_id = %s",
        (booking_id, owner_id),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "booking_not_found", "Booking not found.")


@router.get("/bookings", response_model=list[GuestBookingOut])
def guest_bookings(user: TeamUser, conn: Conn) -> list[dict]:
    conn.execute("SELECT expire_unanswered_bookings()")
    return conn.execute(
        f"""SELECT {GUEST_COLS} {GUEST_FROM}
            WHERE b.owner_id = %s AND bk.status IN ('held', 'checked_in', 'completed', 'cancelled', 'refunded')
            ORDER BY bk.check_in, bk.created_at""",
        (user["owner_id"],),
    ).fetchall()


@router.post("/bookings/{booking_id}/accept", response_model=GuestBookingOut)
def accept(booking_id: UUID, user: TeamUser, conn: Conn) -> dict:
    conn.execute("SELECT accept_booking(%s, %s, %s)", (booking_id, user["owner_id"], user["id"]))
    return _guest_view(conn, booking_id)


@router.post("/bookings/{booking_id}/decline", response_model=GuestBookingOut)
def decline(booking_id: UUID, body: DeclineIn, user: TeamUser, conn: Conn) -> dict:
    conn.execute("SELECT decline_booking(%s, %s, %s, %s)", (booking_id, user["owner_id"], user["id"], body.reason))
    return _guest_view(conn, booking_id)


@router.post("/bookings/{booking_id}/check-in", response_model=GuestBookingOut)
def check_in(booking_id: UUID, body: CheckInIn, user: TeamUser, conn: Conn) -> dict:
    _own_booking(conn, booking_id, user["owner_id"])
    code = conn.execute("SELECT checkin_code FROM bookings WHERE id = %s", (booking_id,)).fetchone()["checkin_code"]
    if not secrets.compare_digest(code, body.code):
        raise api_error(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "wrong_code", "That code doesn't match. Ask the guest to check their booking."
        )
    conn.execute("SELECT check_in_booking(%s, %s, %s)", (booking_id, user["owner_id"], user["id"]))
    return _guest_view(conn, booking_id)


@router.post("/bookings/{booking_id}/no-show", response_model=GuestBookingOut)
def no_show(booking_id: UUID, user: TeamUser, conn: Conn) -> dict:
    conn.execute("SELECT no_show_booking(%s, %s, %s)", (booking_id, user["owner_id"], user["id"]))
    return _guest_view(conn, booking_id)


@router.post("/bookings/{booking_id}/complete", response_model=GuestBookingOut)
def complete(booking_id: UUID, user: TeamUser, conn: Conn) -> dict:
    conn.execute("SELECT complete_booking(%s, %s, %s)", (booking_id, user["owner_id"], user["id"]))
    return _guest_view(conn, booking_id)


@router.post("/bookings/{booking_id}/report", status_code=status.HTTP_201_CREATED)
def report_guest(booking_id: UUID, body: ReportIn, user: TeamUser, conn: Conn) -> dict:
    _own_booking(conn, booking_id, user["owner_id"])
    conn.execute(
        """INSERT INTO guest_reports (booking_id, reporter_id, reason) VALUES (%s, %s, %s)
           ON CONFLICT (booking_id, reporter_id) DO UPDATE SET reason = EXCLUDED.reason, created_at = now()""",
        (booking_id, user["id"], body.reason),
    )
    return {"reported": True, "reason": body.reason}


# ---------- inbox ----------
def _own_conversation(conn: Connection, conversation_id: UUID, owner_id: UUID) -> None:
    row = conn.execute(
        "SELECT 1 FROM conversations c JOIN businesses b ON b.id = c.business_id WHERE c.id = %s AND b.owner_id = %s",
        (conversation_id, owner_id),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "conversation_not_found", "Conversation not found.")


@router.get("/inbox", response_model=list[BizThreadOut])
def inbox(user: TeamUser, conn: Conn) -> list[dict]:
    return conn.execute(
        f"""SELECT c.id AS conversation_id, u.full_name AS guest_name, b.name AS listing_name,
                   {CONTEXT_SQL} AS context, {TAG_SQL} AS tag, lb.id AS booking_id,
                   last.body AS last_message, last.from_guest AS last_from_guest, last.created_at AS last_at,
                   (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id AND m.from_guest AND m.read_at IS NULL)::int AS unread
            FROM conversations c
            JOIN businesses b ON b.id = c.business_id
            JOIN users u ON u.id = c.traveller_id
            {LATEST_BOOKING}
            JOIN LATERAL (SELECT body, from_guest, created_at FROM messages m
                          WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) last ON true
            WHERE b.owner_id = %s
            ORDER BY last.created_at DESC LIMIT 200""",
        (user["owner_id"],),
    ).fetchall()


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageOut])
def conversation_messages(conversation_id: UUID, user: TeamUser, conn: Conn) -> list[dict]:
    _own_conversation(conn, conversation_id, user["owner_id"])
    return messages_of(conn, conversation_id, False)


@router.post("/conversations/{conversation_id}/messages", response_model=list[MessageOut], status_code=status.HTTP_201_CREATED)
def conversation_send(conversation_id: UUID, body: MessageIn, user: TeamUser, conn: Conn) -> list[dict]:
    _own_conversation(conn, conversation_id, user["owner_id"])
    return send(conn, conversation_id, user["id"], False, body)


@router.post("/conversations/{conversation_id}/report", status_code=status.HTTP_201_CREATED)
def report_conversation(conversation_id: UUID, body: ReportIn, user: TeamUser, conn: Conn) -> dict:
    _own_conversation(conn, conversation_id, user["owner_id"])
    return report(conn, conversation_id, user["id"], False, body.reason)


def _booking_conversation(conn: Connection, booking_id: UUID) -> UUID:
    bk = conn.execute("SELECT traveller_id, business_id FROM bookings WHERE id = %s", (booking_id,)).fetchone()
    return conversation_for(conn, bk["traveller_id"], bk["business_id"])


@router.get("/bookings/{booking_id}/conversation")
def booking_conversation(booking_id: UUID, user: TeamUser, conn: Conn) -> dict:
    """The conversation with this booking's guest, so the business can message them from a booking."""
    _own_booking(conn, booking_id, user["owner_id"])
    return {"conversation_id": _booking_conversation(conn, booking_id)}


@router.get("/bookings/{booking_id}/messages", response_model=list[MessageOut])
def business_messages(booking_id: UUID, user: TeamUser, conn: Conn) -> list[dict]:
    _own_booking(conn, booking_id, user["owner_id"])
    return messages_of(conn, _booking_conversation(conn, booking_id), False)


@router.post("/bookings/{booking_id}/messages", response_model=list[MessageOut], status_code=status.HTTP_201_CREATED)
def business_send(booking_id: UUID, body: MessageIn, user: TeamUser, conn: Conn) -> list[dict]:
    _own_booking(conn, booking_id, user["owner_id"])
    return send(conn, _booking_conversation(conn, booking_id), user["id"], False, body)


# ---------- reviews ----------
REVIEW_SQL = """SELECT v.id, v.author_name, v.traveller_type, v.rating, v.body, v.created_at, v.reply, b.name AS listing_name
  FROM reviews v JOIN businesses b ON b.id = v.business_id WHERE b.owner_id = %s"""


@router.get("/reviews", response_model=list[BizReviewOut])
def my_reviews(user: TeamUser, conn: Conn) -> list[dict]:
    return conn.execute(REVIEW_SQL + " ORDER BY (v.reply = '') DESC, v.created_at DESC LIMIT 100", (user["owner_id"],)).fetchall()


@router.put("/reviews/{review_id}/reply", response_model=BizReviewOut)
def reply_review(review_id: int, body: ReplyIn, user: TeamUser, conn: Conn) -> dict:
    row = conn.execute(
        """UPDATE reviews v SET reply = %s, replied_at = now() FROM businesses b
           WHERE v.id = %s AND b.id = v.business_id AND b.owner_id = %s RETURNING v.id""",
        (body.text, review_id, user["owner_id"]),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "review_not_found", "Review not found.")
    return conn.execute(REVIEW_SQL + " AND v.id = %s", (user["owner_id"], review_id)).fetchone()


# ---------- dashboard ----------
_NEEDS = ("kids", "halal", "stepfree", "solo", "quiet", "vegan", "gluten", "pets", "photo")


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(user: TeamUser, conn: Conn) -> dict:
    owner = user["owner_id"]
    conn.execute("SELECT expire_unanswered_bookings()")
    month = conn.execute(
        """SELECT count(*)::int AS n,
                  COALESCE(sum(bk.payout_cents) FILTER (WHERE bk.status IN ('checked_in', 'completed')
                                                        OR (bk.status = 'cancelled' AND bk.payout_cents > 0)), 0)::int AS earned,
                  COALESCE(mode() WITHIN GROUP (ORDER BY bk.currency), 'USD') AS currency
           FROM bookings bk JOIN businesses b ON b.id = bk.business_id
           WHERE b.owner_id = %s AND bk.status IN ('held', 'checked_in', 'completed', 'cancelled')
             AND date_trunc('month', bk.check_in) = date_trunc('month', current_date)""",
        (owner,),
    ).fetchone()
    rating = conn.execute(
        """SELECT round(avg(v.rating)::numeric, 1)::float8 AS rating, count(*)::int AS n
           FROM reviews v JOIN businesses b ON b.id = v.business_id WHERE b.owner_id = %s""",
        (owner,),
    ).fetchone()
    answers = conn.execute(
        """SELECT count(*) FILTER (WHERE bk.accepted_at IS NOT NULL OR bk.decline_reason NOT IN ('', 'No answer in time'))::int AS answered,
                  count(*)::int AS total,
                  avg(extract(epoch FROM (bk.accepted_at - bk.created_at)) / 3600) FILTER (WHERE bk.accepted_at IS NOT NULL) AS hours
           FROM bookings bk JOIN businesses b ON b.id = bk.business_id
           WHERE b.owner_id = %s AND bk.status <> 'pending_payment' AND bk.status <> 'expired'
             AND bk.created_at > now() - interval '90 days'
             AND NOT (bk.status = 'held' AND bk.accepted_at IS NULL)""",
        (owner,),
    ).fetchone()
    supported = conn.execute(
        "SELECT DISTINCT unnest(needs_supported) AS n FROM businesses WHERE owner_id = %s AND status = 'verified'", (owner,)
    ).fetchall()
    supported = {r["n"] for r in supported}
    counts = {
        r["n"]: r["c"]
        for r in conn.execute("SELECT n, count(*)::int AS c FROM users, unnest(needs) n WHERE role = 'traveller' GROUP BY n").fetchall()
    }
    fit = sorted(({"need": n, "travellers": counts.get(n, 0)} for n in supported if counts.get(n)), key=lambda x: -x["travellers"])
    missing = sorted(
        ({"need": n, "travellers": c} for n, c in counts.items() if n not in supported and n in _NEEDS), key=lambda x: -x["travellers"]
    )
    requests = conn.execute(
        f"""SELECT {GUEST_COLS} {GUEST_FROM}
            WHERE b.owner_id = %s AND bk.status = 'held' AND bk.accepted_at IS NULL ORDER BY bk.answer_by""",
        (owner,),
    ).fetchall()
    today = conn.execute(
        """SELECT bk.id AS booking_id, CASE WHEN bk.check_in = current_date THEN 'in' ELSE 'out' END AS kind,
                  CASE WHEN bk.check_in = current_date THEN b.check_in_time ELSE b.check_out_time END AS at,
                  u.full_name AS guest_name, r.name AS room_name, b.name AS listing_name, bk.guests, bk.status,
                  bk.total_cents, bk.currency
           FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN rooms r ON r.id = bk.room_id
           JOIN users u ON u.id = bk.traveller_id
           WHERE b.owner_id = %s AND (
             (bk.check_in = current_date AND bk.status IN ('held', 'checked_in'))
             OR (bk.check_out = current_date AND bk.status = 'checked_in'))
           ORDER BY at""",
        (owner,),
    ).fetchall()
    latest = conn.execute(REVIEW_SQL + " ORDER BY v.created_at DESC LIMIT 1", (owner,)).fetchone()
    waiting = conn.execute(
        "SELECT count(*)::int AS n FROM reviews v JOIN businesses b ON b.id = v.business_id WHERE b.owner_id = %s AND v.reply = ''",
        (owner,),
    ).fetchone()["n"]
    total = answers["total"]
    # Tonight: rooms taken out of all active rooms, who arrives and leaves today, and money from today's check-ins.
    tonight = conn.execute(
        """SELECT
             COALESCE((SELECT sum(r.units) FROM rooms r JOIN businesses b ON b.id = r.business_id
                       WHERE b.owner_id = %(o)s AND r.is_active), 0)::int AS rooms,
             (SELECT count(*) FROM bookings bk JOIN businesses b ON b.id = bk.business_id
              WHERE b.owner_id = %(o)s AND bk.status IN ('held', 'checked_in')
                AND bk.check_in <= current_date AND bk.check_out > current_date)::int AS booked,
             (SELECT count(*) FROM bookings bk JOIN businesses b ON b.id = bk.business_id
              WHERE b.owner_id = %(o)s AND bk.check_in = current_date AND bk.status IN ('held', 'checked_in'))::int AS arriving,
             (SELECT count(*) FROM bookings bk JOIN businesses b ON b.id = bk.business_id
              WHERE b.owner_id = %(o)s AND bk.check_out = current_date AND bk.status IN ('checked_in', 'completed'))::int AS leaving,
             COALESCE((SELECT sum(bk.payout_cents) FROM bookings bk JOIN businesses b ON b.id = bk.business_id
              WHERE b.owner_id = %(o)s AND bk.check_in = current_date AND bk.status IN ('checked_in', 'completed')), 0)::int AS earned""",
        {"o": owner},
    ).fetchone()
    return {
        "tonight": {
            "rooms": tonight["rooms"],
            "booked": min(tonight["booked"], tonight["rooms"]) if tonight["rooms"] else tonight["booked"],
            "arriving": tonight["arriving"],
            "leaving": tonight["leaving"],
            "earned_today_cents": tonight["earned"] if user["is_owner"] else 0,
        },
        "stats": {
            "bookings_month": month["n"],
            "earned_month_cents": month["earned"] if user["is_owner"] else 0,
            "currency": month["currency"],
            "rating": rating["rating"],
            "review_count": rating["n"],
            "answer_rate": round(100 * answers["answered"] / total) if total else None,
            "answer_hours": round(float(answers["hours"]), 1) if answers["hours"] is not None else None,
        },
        "fit_needs": fit[:4],
        "tip_need": missing[0] if missing else None,
        "requests": requests,
        "today": today,
        "latest_review": latest,
        "reviews_waiting": waiting,
    }


# ---------- earnings ----------
def _friday_after(d: date) -> date:
    return d + timedelta(days=(4 - d.weekday()) % 7 or 7)


EARN_SQL = """SELECT bk.check_in, bk.check_out, bk.status, bk.total_cents, bk.refund_cents, bk.fee_cents, bk.payout_cents,
  bk.currency, bk.no_show, bk.decline_reason, u.full_name AS guest_name, r.name AS room_name, bk.ref, b.name AS listing_name
  FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN rooms r ON r.id = bk.room_id JOIN users u ON u.id = bk.traveller_id
  WHERE b.owner_id = %s AND bk.status IN ('held', 'checked_in', 'completed', 'cancelled', 'refunded')"""


def _earned(row: dict) -> bool:
    """Money counts as earned once the guest checked in (or never came)."""
    return row["status"] in ("checked_in", "completed") or (row["status"] == "cancelled" and row["payout_cents"] > 0)


@router.get("/earnings", response_model=EarningsOut)
def earnings(user: TeamUser, conn: Conn) -> dict:
    _owner_only(user)
    rows = conn.execute(EARN_SQL, (user["owner_id"],)).fetchall()
    today = date.today()
    currency = max({r["currency"] for r in rows} or {"USD"}, key=lambda c: sum(1 for r in rows if r["currency"] == c))
    rows = [r for r in rows if r["currency"] == currency]

    payouts: dict[date, int] = {}
    for r in rows:
        if _earned(r):
            payday = _friday_after(r["check_in"])
            payouts[payday] = payouts.get(payday, 0) + r["payout_cents"]
    ready = sum(c for d, c in payouts.items() if d > today)
    upcoming = sorted(d for d in payouts if d > today)
    waiting = [r for r in rows if r["status"] == "held" and r["check_in"] >= today - timedelta(days=1)]

    in_month = [r for r in rows if r["check_in"].year == today.year and r["check_in"].month == today.month]
    month_gross = sum(r["total_cents"] for r in in_month)
    month_refund = sum(r["refund_cents"] for r in in_month)
    month_fee = sum(r["fee_cents"] for r in in_month)
    refunds = [
        {
            "guest_name": r["guest_name"],
            "room_name": r["room_name"],
            "check_in": r["check_in"],
            "check_out": r["check_out"],
            "cents": r["refund_cents"],
            "why": f"Declined: {r['decline_reason']}"
            if r["decline_reason"]
            else ("Guest didn't come" if r["no_show"] else "Cancelled inside your free cancellation time"),
        }
        for r in in_month
        if r["refund_cents"]
    ]

    def month_start(back: int) -> date:
        y, m = today.year, today.month - back
        while m < 1:
            m, y = m + 12, y - 1
        return date(y, m, 1)

    months = []
    for back in range(5, -1, -1):
        start = month_start(back)
        cents = sum(
            r["payout_cents"] for r in rows if _earned(r) and (r["check_in"].year, r["check_in"].month) == (start.year, start.month)
        )
        months.append({"label": start.strftime("%b"), "cents": cents})
    weeks = []
    monday = today - timedelta(days=today.weekday())
    for back in range(3, -1, -1):
        start = monday - timedelta(weeks=back)
        cents = sum(r["payout_cents"] for r in rows if _earned(r) and start <= r["check_in"] < start + timedelta(days=7))
        weeks.append({"label": f"{start.day} {start:%b}", "cents": cents})

    payout = conn.execute("SELECT payout FROM users WHERE id = %s", (user["owner_id"],)).fetchone()["payout"]
    fee_bps = conn.execute("SELECT (value #>> '{}')::int AS v FROM settings WHERE key = 'platform_fee_bps'").fetchone()
    return {
        "currency": currency,
        "ready_cents": ready,
        "next_payout": upcoming[0] if upcoming else None,
        "waiting_cents": sum(r["payout_cents"] for r in waiting),
        "waiting_count": len(waiting),
        "month_label": today.strftime("%B"),
        "month_bookings": sum(1 for r in in_month if r["status"] != "refunded" or r["decline_reason"] == ""),
        "month_gross_cents": month_gross,
        "month_refund_cents": month_refund,
        "month_refunds": refunds,
        "month_fee_cents": month_fee,
        "month_earn_cents": month_gross - month_refund - month_fee,
        "fee_percent": (fee_bps["v"] if fee_bps else 1000) / 100,
        "months": months,
        "weeks": weeks,
        "payouts": [{"date": d, "cents": c, "sent": d <= today} for d, c in sorted(payouts.items(), reverse=True)[:8]],
        "payout": _mask(payout),
    }


@router.get("/statement")
def statement(user: TeamUser, conn: Conn, month: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}$")] = None) -> Response:
    """One month of bookings, refunds and fees as a CSV file."""
    _owner_only(user)
    first = date.fromisoformat(f"{month}-01") if month else date.today().replace(day=1)
    rows = [
        r
        for r in conn.execute(EARN_SQL + " ORDER BY bk.check_in", (user["owner_id"],)).fetchall()
        if (r["check_in"].year, r["check_in"].month) == (first.year, first.month)
    ]
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(
        ["Booking", "Listing", "Room", "Guest", "Check-in", "Check-out", "Status", "Currency", "Total", "Refund", "Romoa fee", "You earn"]
    )
    for r in rows:
        w.writerow(
            [
                r["ref"],
                r["listing_name"],
                r["room_name"],
                r["guest_name"],
                r["check_in"],
                r["check_out"],
                r["status"],
                r["currency"],
                f"{r['total_cents'] / 100:.2f}",
                f"{r['refund_cents'] / 100:.2f}",
                f"{r['fee_cents'] / 100:.2f}",
                f"{r['payout_cents'] / 100:.2f}",
            ]
        )
    name = f"romoa-statement-{first:%Y-%m}.csv"
    return Response(out.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}"'})


# ---------- team ----------
@router.get("/team", response_model=list[TeamMember])
def team(user: TeamUser, conn: Conn) -> list[dict]:
    return conn.execute(
        """SELECT u.id, u.full_name AS name, u.email::text AS email, true AS is_owner FROM users u WHERE u.id = %(o)s
           UNION ALL
           SELECT u.id, u.full_name, u.email::text, false FROM business_staff s JOIN users u ON u.id = s.staff_id
           WHERE s.owner_id = %(o)s""",
        {"o": user["owner_id"]},
    ).fetchall()


@router.post("/team", response_model=list[TeamMember], status_code=status.HTTP_201_CREATED)
def add_staff(body: TeamIn, user: TeamUser, conn: Conn) -> list[dict]:
    _owner_only(user)
    staff = conn.execute("SELECT id, role FROM users WHERE email = %s", (body.email,)).fetchone()
    if staff is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "user_not_found", "No Romoa account uses that email. Ask them to sign up first.")
    if staff["id"] == user["id"] or staff["role"] != "traveller":
        raise api_error(status.HTTP_409_CONFLICT, "cannot_add", "That account runs its own business and can't join a team.")
    taken = conn.execute("SELECT owner_id FROM business_staff WHERE staff_id = %s", (staff["id"],)).fetchone()
    if taken and taken["owner_id"] != user["id"]:
        raise api_error(status.HTTP_409_CONFLICT, "cannot_add", "That person is already on another business's team.")
    conn.execute("INSERT INTO business_staff (owner_id, staff_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", (user["id"], staff["id"]))
    return team(user, conn)


@router.delete("/team/{staff_id}", response_model=list[TeamMember])
def remove_staff(staff_id: UUID, user: TeamUser, conn: Conn) -> list[dict]:
    _owner_only(user)
    conn.execute("DELETE FROM business_staff WHERE owner_id = %s AND staff_id = %s", (user["id"], staff_id))
    return team(user, conn)
