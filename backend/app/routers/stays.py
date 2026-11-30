"""Stay pages: nearby search, details with Fit For Me, and room availability."""

from __future__ import annotations

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status
from psycopg import Connection

from ..deps import Conn, OptionalUser, api_error
from ..schemas import RoomAvailability, StayCard, StayDetail
from .destinations import NeedsQuery, needs_for

router = APIRouter(prefix="/stays", tags=["stays"])

_FIT_ORDER = ["kids", "halal", "stepfree", "solo", "quiet", "vegan"]


def load_stay(conn: Connection, stay_id: UUID, needs: list[str], include_inactive: bool) -> dict | None:
    biz = conn.execute(
        """SELECT b.id, b.name, b.kind, b.about, b.address, b.lat, b.lng, d.slug AS destination_slug,
                  b.status, b.currency, b.needs_supported, b.needs_verified, b.check_in_time,
                  b.check_out_time, b.cancellation, b.owner_id,
                  romoa_fit_score(%s::text[], b.needs_supported) AS fit
           FROM businesses b LEFT JOIN destinations d ON d.id = b.destination_id
           WHERE b.id = %s""",
        (needs, stay_id),
    ).fetchone()
    if biz is None:
        return None
    active = "" if include_inactive else " AND is_active"
    biz["photos"] = conn.execute(
        "SELECT id, url, position FROM business_photos WHERE business_id = %s ORDER BY position, id", (stay_id,)
    ).fetchall()
    biz["rooms"] = conn.execute(
        f"""SELECT id, name, description, sleeps, units, price_cents, is_active FROM rooms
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
    return conn.execute("SELECT * FROM search_stays(NULL, %s::text[], %s, %s, %s)", (needs_for(needs, user), lat, lng, km)).fetchall()


@router.get("/{stay_id}", response_model=StayDetail)
def get_stay(stay_id: UUID, conn: Conn, user: OptionalUser, needs: NeedsQuery = None) -> dict:
    stay = load_stay(conn, stay_id, needs_for(needs, user), include_inactive=False)
    if stay is None or (stay["status"] != "verified" and not _can_see_any_status(user, stay["owner_id"])):
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", "Stay not found.")
    return stay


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
    return conn.execute(
        """SELECT r.id AS room_id, r.name, r.sleeps,
                  GREATEST(rooms_free(r.id, %(ci)s, %(co)s), 0) AS free,
                  %(n)s AS nights, r.price_cents, r.price_cents * %(n)s AS stay_cents
           FROM rooms r WHERE r.business_id = %(id)s AND r.is_active
           ORDER BY r.price_cents, r.name""",
        {"ci": check_in, "co": check_out, "n": nights, "id": stay_id},
    ).fetchall()
