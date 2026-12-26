"""Stay and service pages: nearby search, details with Fit For Me, room availability, reviews and saves."""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, status
from psycopg import Connection

from ..deps import Conn, OptionalUser, VerifiedUser, api_error
from ..schemas import ReviewIn, ReviewOut, ReviewsOut, RoomAvailability, SavedOut, StayCard, StayDetail
from .destinations import NeedsQuery, needs_for

router = APIRouter(prefix="/stays", tags=["stays"])
services_router = APIRouter(prefix="/services", tags=["services"])

_FIT_ORDER = ["kids", "halal", "stepfree", "solo", "quiet", "vegan", "gluten", "pets", "photo"]


def load_stay(conn: Connection, stay_id: UUID, needs: list[str], include_inactive: bool, user_id=None) -> dict | None:
    biz = conn.execute(
        """SELECT b.id, b.name, b.kind, b.about, b.address, b.lat, b.lng, d.slug AS destination_slug,
                  b.status, b.currency, b.needs_supported, b.needs_verified, b.check_in_time,
                  b.check_out_time, b.cancellation, b.owner_id, b.tagline, b.duration_label,
                  b.min_nights, b.weekend_pct, b.season_pct, b.paused, b.phone, b.logo_url, b.amenities, b.languages,
                  b.directions, b.open_24h, b.hours, b.whatsapp, b.rules,
                  (SELECT round(avg(extract(epoch FROM (bk.accepted_at - bk.created_at)) / 3600)::numeric, 1)::float8
                   FROM bookings bk WHERE bk.business_id = b.id AND bk.accepted_at IS NOT NULL
                     AND bk.created_at > now() - interval '90 days') AS answer_hours,
                  romoa_fit_score(%(needs)s::text[], b.needs_supported) AS fit,
                  (SELECT round(avg(v.rating)::numeric, 1)::float8 FROM reviews v WHERE v.business_id = b.id) AS rating,
                  (SELECT count(*) FROM reviews v WHERE v.business_id = b.id)::int AS review_count,
                  EXISTS (SELECT 1 FROM saved_businesses s WHERE s.business_id = b.id AND s.user_id = %(u)s) AS saved
           FROM businesses b LEFT JOIN destinations d ON d.id = b.destination_id
           WHERE b.id = %(id)s""",
        {"needs": needs, "id": stay_id, "u": user_id},
    ).fetchone()
    if biz is None:
        return None
    if not include_inactive:
        biz["phone"] = ""  # travellers get the phone number on their booking, not before
    active = "" if include_inactive else " AND is_active"
    biz["photos"] = conn.execute(
        "SELECT id, url, position FROM business_photos WHERE business_id = %s ORDER BY position, id", (stay_id,)
    ).fetchall()
    biz["rooms"] = conn.execute(
        f"""SELECT id, name, description, sleeps, units, price_cents, is_active, photos, amenities, needs FROM rooms
            WHERE business_id = %s{active} ORDER BY price_cents, name""",
        (stay_id,),
    ).fetchall()
    biz["extras"] = conn.execute(
        f"""SELECT id, name, price_cents, is_active FROM extras
            WHERE business_id = %s{active} ORDER BY name""",
        (stay_id,),
    ).fetchall()
    supported = set(biz["needs_supported"])
    biz["fit_items"] = [{"need": n, "met": n in supported} for n in _FIT_ORDER if n in needs]
    from .biz_tools import stay_deals, stay_updates  # here to avoid a circular import

    biz["deals"] = stay_deals(conn, stay_id)
    biz["updates"] = stay_updates(conn, stay_id, count_seen=not include_inactive and biz["status"] == "verified")
    return biz


def _can_see_any_status(user: dict | None, owner_id: UUID) -> bool:
    return user is not None and (user["role"] == "admin" or user["id"] == owner_id)


@router.get("/nearby", response_model=list[StayCard])
def stays_nearby(
    conn: Conn,
    user: OptionalUser,
    lat: Annotated[float, Query(ge=-90, le=90)],
    lng: Annotated[float, Query(ge=-180, le=180)],
    km: Annotated[float, Query(gt=0, le=50)] = 10,
    needs: NeedsQuery = None,
) -> list[dict]:
    rows = conn.execute("SELECT * FROM search_stays(NULL, %s::text[], %s, %s, %s)", (needs_for(needs, user), lat, lng, km)).fetchall()
    from .biz_tools import count_seen

    count_seen(conn, rows, "map")
    return rows


def _visible(conn: Connection, business_id: UUID, user: dict | None, stay: bool, needs: list[str]) -> dict:
    found = load_stay(conn, business_id, needs, include_inactive=False, user_id=user["id"] if user else None)
    is_stay = found is not None and found["kind"] in ("hotel", "guesthouse", "lodge", "villa", "apartment")
    if found is None or is_stay != stay or (found["status"] != "verified" and not _can_see_any_status(user, found["owner_id"])):
        what = "Stay" if stay else "Service"
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", f"{what} not found.")
    return found


Source = Literal["search", "explore", "map", "fit", "other"]


def _opened(conn: Connection, found: dict, user: dict | None, src: str) -> dict:
    """Count a visit to the page (not by the owner), for the business's "Views & bookings"."""
    if found["status"] == "verified" and (user is None or user["id"] != found["owner_id"]):
        from .biz_tools import count_opened

        count_opened(conn, found["id"], src)
    return found


@router.get("/{stay_id}", response_model=StayDetail)
def get_stay(stay_id: UUID, conn: Conn, user: OptionalUser, needs: NeedsQuery = None, src: Source = "other") -> dict:
    return _opened(conn, _visible(conn, stay_id, user, True, needs_for(needs, user)), user, src)


@services_router.get("/{service_id}", response_model=StayDetail)
def get_service(service_id: UUID, conn: Conn, user: OptionalUser, needs: NeedsQuery = None, src: Source = "other") -> dict:
    """A service page. Its offers (and prices) are in `extras`; `rooms` is always empty."""
    return _opened(conn, _visible(conn, service_id, user, False, needs_for(needs, user)), user, src)


# ---------- reviews ----------
def _reviews(conn: Connection, business_id: UUID, traveller_type: str | None, limit: int) -> dict:
    summary = conn.execute(
        """SELECT round(avg(rating)::numeric, 1)::float8 AS rating, count(*)::int AS count
           FROM reviews WHERE business_id = %s""",
        (business_id,),
    ).fetchone()
    items = conn.execute(
        """SELECT id, author_name, traveller_type, rating, body, created_at, reply FROM reviews
           WHERE business_id = %(b)s AND (%(t)s::text IS NULL OR traveller_type = %(t)s)
           ORDER BY created_at DESC, id DESC LIMIT %(n)s""",
        {"b": business_id, "t": traveller_type, "n": limit},
    ).fetchall()
    return {**summary, "items": items}


TypeFilter = Annotated[str | None, Query(pattern="^(family|halal|solo|couple|friends|access)$")]
Limit = Annotated[int, Query(ge=1, le=100)]


@router.get("/{stay_id}/reviews", response_model=ReviewsOut)
def stay_reviews(stay_id: UUID, conn: Conn, user: OptionalUser, type: TypeFilter = None, limit: Limit = 20) -> dict:  # noqa: A002
    _visible(conn, stay_id, user, True, [])
    return _reviews(conn, stay_id, type, limit)


@services_router.get("/{service_id}/reviews", response_model=ReviewsOut)
def service_reviews(service_id: UUID, conn: Conn, user: OptionalUser, type: TypeFilter = None, limit: Limit = 20) -> dict:  # noqa: A002
    _visible(conn, service_id, user, False, [])
    return _reviews(conn, service_id, type, limit)


def _write_review(conn: Connection, business_id: UUID, user: dict, body: ReviewIn, stay: bool) -> dict:
    _visible(conn, business_id, user, stay, [])
    if stay:
        allowed = conn.execute(
            """SELECT 1 FROM bookings WHERE business_id = %s AND traveller_id = %s
               AND (status = 'completed' OR (status = 'checked_in' AND check_out <= current_date))""",
            (business_id, user["id"]),
        ).fetchone()
    else:
        allowed = conn.execute(
            """SELECT 1 FROM plan_items p JOIN trips t ON t.id = p.trip_id
               WHERE p.business_id = %s AND t.user_id = %s AND t.start_date IS NOT NULL
                 AND t.start_date + p.day <= current_date""",
            (business_id, user["id"]),
        ).fetchone()
    if allowed is None:
        raise api_error(status.HTTP_403_FORBIDDEN, "not_a_guest", "You can review a place after you have been there.")
    first_name = (user["full_name"] or "Traveller").split()[0][:60]
    return conn.execute(
        """INSERT INTO reviews (business_id, author_id, author_name, traveller_type, rating, body)
           VALUES (%s, %s, %s, %s, %s, %s)
           ON CONFLICT (business_id, author_id) DO UPDATE
             SET rating = EXCLUDED.rating, body = EXCLUDED.body, traveller_type = EXCLUDED.traveller_type, created_at = now()
           RETURNING id, author_name, traveller_type, rating, body, created_at""",
        (business_id, user["id"], first_name, body.traveller_type, body.rating, body.body),
    ).fetchone()


@router.post("/{stay_id}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def review_stay(stay_id: UUID, body: ReviewIn, conn: Conn, user: VerifiedUser) -> dict:
    """Only after a completed stay. Writing again replaces your earlier review."""
    return _write_review(conn, stay_id, user, body, True)


@services_router.post("/{service_id}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def review_service(service_id: UUID, body: ReviewIn, conn: Conn, user: VerifiedUser) -> dict:
    """Only after the day it was in your trip plan."""
    return _write_review(conn, service_id, user, body, False)


# ---------- saves ----------
def _save(conn: Connection, business_id: UUID, user: dict, stay: bool, on: bool) -> dict:
    _visible(conn, business_id, user, stay, [])
    if on:
        conn.execute(
            "INSERT INTO saved_businesses (user_id, business_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", (user["id"], business_id)
        )
    else:
        conn.execute("DELETE FROM saved_businesses WHERE user_id = %s AND business_id = %s", (user["id"], business_id))
    return {"saved": on}


@router.put("/{stay_id}/save", response_model=SavedOut)
def save_stay(stay_id: UUID, conn: Conn, user: VerifiedUser) -> dict:
    return _save(conn, stay_id, user, True, True)


@router.delete("/{stay_id}/save", response_model=SavedOut)
def unsave_stay(stay_id: UUID, conn: Conn, user: VerifiedUser) -> dict:
    return _save(conn, stay_id, user, True, False)


@services_router.put("/{service_id}/save", response_model=SavedOut)
def save_service(service_id: UUID, conn: Conn, user: VerifiedUser) -> dict:
    return _save(conn, service_id, user, False, True)


@services_router.delete("/{service_id}/save", response_model=SavedOut)
def unsave_service(service_id: UUID, conn: Conn, user: VerifiedUser) -> dict:
    return _save(conn, service_id, user, False, False)


@router.get("/{stay_id}/availability", response_model=list[RoomAvailability])
def availability(
    stay_id: UUID,
    conn: Conn,
    check_in: Annotated[date, Query()],
    check_out: Annotated[date, Query()],
) -> list[dict]:
    nights = (check_out - check_in).days
    if nights < 1 or nights > 60:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_dates", "Choose between 1 and 60 nights.")
    if check_in < date.today():
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_dates", "Check-in cannot be in the past.")
    if conn.execute("SELECT 1 FROM businesses WHERE id = %s AND status = 'verified'", (stay_id,)).fetchone() is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", "Stay not found.")
    rows = conn.execute(
        """SELECT r.id AS room_id, r.name, r.sleeps,
                  CASE WHEN b.paused OR romoa_fully_booked(b.id, %(ci)s, %(co)s) OR EXISTS (SELECT 1 FROM business_closed c
                                                WHERE c.business_id = b.id AND c.day >= %(ci)s AND c.day < %(co)s)
                       THEN 0 ELSE GREATEST(rooms_free(r.id, %(ci)s, %(co)s), 0) END AS free,
                  romoa_fully_booked(b.id, %(ci)s, %(co)s) AS fully_booked,
                  %(n)s AS nights, r.price_cents,
                  (SELECT sum(romoa_night_price(r.price_cents, d::date, b.weekend_pct, b.season_pct, b.season_from, b.season_to))
                   FROM generate_series(%(ci)s::date, %(co)s::date - 1, interval '1 day') d)::int AS full_cents
           FROM rooms r JOIN businesses b ON b.id = r.business_id
           WHERE r.business_id = %(id)s AND r.is_active
           ORDER BY r.price_cents, r.name""",
        {"ci": check_in, "co": check_out, "n": nights, "id": stay_id},
    ).fetchall()
    deal = conn.execute("SELECT kind, pct FROM romoa_best_deal(%s, %s, %s, current_date)", (stay_id, check_in, check_out)).fetchone()
    from .biz_tools import deal_label

    rule = conn.execute("SELECT rule FROM business_deals WHERE business_id = %s AND kind = %s", (stay_id, deal["kind"])).fetchone() if deal else None
    for r in rows:
        off = round(r["full_cents"] * deal["pct"] / 100) if deal else 0
        r["stay_cents"] = r["full_cents"] - off
        r["deal_label"] = deal_label(deal["kind"], deal["pct"], rule["rule"]) if deal else ""
    return rows
