"""Destinations and stay search."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query, status

from ..deps import Conn, OptionalUser, api_error
from ..schemas import DestinationCard, DestinationDetail, Need, StayCard

router = APIRouter(tags=["destinations"])

NeedsQuery = Annotated[list[Need] | None, Query(description="Override the signed-in user's needs")]


def needs_for(needs: list[str] | None, user: dict | None) -> list[str]:
    """Explicit ?needs= wins; otherwise the signed-in traveller's saved needs; otherwise none."""
    if needs is not None:
        return list(dict.fromkeys(needs))
    return list(user["needs"]) if user else []


@router.get("/destinations", response_model=list[DestinationCard])
def list_destinations(conn: Conn, user: OptionalUser, needs: NeedsQuery = None) -> list[dict]:
    """Trending first: most bookings in the last 30 days, then most stays."""
    return conn.execute(
        """SELECT d.slug, d.name, d.country, d.city, d.summary, d.lat, d.lng, d.interests,
                  count(b.id) FILTER (WHERE b.status = 'verified')::int AS stay_count,
                  CASE WHEN cardinality(%(needs)s::text[]) = 0 THEN NULL
                       ELSE (count(b.id) FILTER (WHERE b.status = 'verified'
                               AND romoa_fit_score(%(needs)s::text[], b.needs_supported) = 100))::int
                  END AS fit_count,
                  (SELECT count(*) FROM bookings k JOIN businesses kb ON kb.id = k.business_id
                    WHERE kb.destination_id = d.id AND k.created_at > now() - interval '30 days'
                      AND k.status NOT IN ('expired', 'cancelled', 'refunded'))::int AS recent_bookings
           FROM destinations d
           LEFT JOIN businesses b ON b.destination_id = d.id
           GROUP BY d.id
           ORDER BY recent_bookings DESC, stay_count DESC, d.name""",
        {"needs": needs_for(needs, user)},
    ).fetchall()


@router.get("/destinations/{slug}", response_model=DestinationDetail)
def get_destination(slug: str, conn: Conn) -> dict:
    row = conn.execute(
        "SELECT slug, name, country, city, summary, lat, lng, interests, emergency, know FROM destinations WHERE slug = %s",
        (slug,),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    return row


@router.get("/destinations/{slug}/stays", response_model=list[StayCard])
def stays_in_destination(slug: str, conn: Conn, user: OptionalUser, needs: NeedsQuery = None) -> list[dict]:
    if conn.execute("SELECT 1 FROM destinations WHERE slug = %s", (slug,)).fetchone() is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    return conn.execute("SELECT * FROM search_stays(%s, %s::text[])", (slug, needs_for(needs, user))).fetchall()
