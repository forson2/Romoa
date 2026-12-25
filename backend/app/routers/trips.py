"""Trips and their day-by-day plans."""

from __future__ import annotations

import json
from datetime import date, time
from uuid import UUID

from fastapi import APIRouter, status
from psycopg import Connection

from ..deps import Conn, VerifiedUser, api_error
from ..schemas import PlanDayIn, PlanItemIn, PlanItemUpdate, PlanTripIn, TripDetail, TripIn, TripOut, TripUpdate
from .bookings import BOOKING_COLS, BOOKING_FROM

router = APIRouter(prefix="/trips", tags=["trips"])

_TRIP_COLS = """t.id, t.start_date, t.end_date, t.day_count, t.adults, t.kids, t.checks, t.created_at, t.other_cents, t.memory_saved_at,
  json_build_object('slug', d.slug, 'name', d.name, 'country', d.country, 'lat', d.lat, 'lng', d.lng) AS destination,
  (SELECT count(*) FROM plan_items p WHERE p.trip_id = t.id)::int AS item_count"""
_TRIP_FROM = "FROM trips t JOIN destinations d ON d.id = t.destination_id"
_ITEM_COLS = """p.id, p.day, p.at, p.title, p.note, p.kind, p.business_id, p.place_id, p.cost_cents, p.cost_estimated,
  (p.done_at IS NOT NULL) AS done, p.memory_note, p.suggested, coalesce(b.lat, pl.lat) AS lat, coalesce(b.lng, pl.lng) AS lng"""
_ITEM_FROM = "FROM plan_items p LEFT JOIN businesses b ON b.id = p.business_id LEFT JOIN places pl ON pl.id = p.place_id"


def _own(conn: Connection, trip_id: UUID, user: dict) -> dict:
    row = conn.execute("SELECT id, destination_id, day_count FROM trips WHERE id = %s AND user_id = %s", (trip_id, user["id"])).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "trip_not_found", "Trip not found.")
    return row


def trip_detail(conn: Connection, trip_id: UUID, user: dict) -> dict:
    trip = conn.execute(f"SELECT {_TRIP_COLS}, t.destination_id {_TRIP_FROM} WHERE t.id = %s", (trip_id,)).fetchone()
    trip["items"] = conn.execute(f"SELECT {_ITEM_COLS} {_ITEM_FROM} WHERE p.trip_id = %s ORDER BY p.day, p.at, p.id", (trip_id,)).fetchall()
    # Stays you booked in this destination that overlap the trip (or any, for a trip with no dates yet).
    trip["bookings"] = conn.execute(
        f"""SELECT {BOOKING_COLS} {BOOKING_FROM}
            WHERE bk.traveller_id = %(u)s AND b.destination_id = %(d)s AND bk.status <> 'expired'
              AND (%(s)s::date IS NULL OR (bk.check_in <= %(e)s AND bk.check_out >= %(s)s))
            ORDER BY bk.check_in, bk.created_at""",
        {"u": user["id"], "d": trip["destination_id"], "s": trip["start_date"], "e": trip["end_date"]},
    ).fetchall()
    live = [b for b in trip["bookings"] if b["status"] not in ("cancelled", "refunded")]
    trip["stay_cents"] = sum(b["total_cents"] for b in live)
    trip["services_cents"] = sum(i["cost_cents"] for i in trip["items"])
    trip["currency"] = live[0]["currency"] if live else _currency(conn, trip["destination_id"])
    # No stay booked yet: count a typical stay here so the total is closer to the real trip.
    nights = max(trip["day_count"] - 1, 1)
    trip["stay_estimate_cents"] = 0 if live else _typical_stay(conn, trip["destination_id"], trip["currency"]) * nights
    trip["total_cents"] = trip["stay_cents"] + trip["stay_estimate_cents"] + trip["services_cents"] + trip["other_cents"]
    trip["estimated"] = trip["stay_estimate_cents"] > 0 or any(i["cost_estimated"] for i in trip["items"])
    return trip


# ---------- what the trip will roughly cost ----------
def _currency(conn: Connection, destination_id: int) -> str:
    return conn.execute(
        "SELECT coalesce(min(currency), 'USD') AS c FROM businesses WHERE destination_id = %s AND status = 'verified'",
        (destination_id,),
    ).fetchone()["c"]


def _typical_stay(conn: Connection, destination_id: int, currency: str) -> int:
    """A typical night here: the middle of each stay's cheapest room."""
    row = conn.execute(
        """SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY p) AS n FROM (
             SELECT min(r.price_cents) AS p FROM rooms r JOIN businesses b ON b.id = r.business_id
             WHERE b.destination_id = %s AND b.status = 'verified' AND b.currency = %s AND r.is_active
             GROUP BY b.id) x""",
        (destination_id, currency),
    ).fetchone()
    return int(row["n"] or 0)


MEAL_WORDS = ("lunch", "dinner", "plate", "ramen", "udon", "menu", "pilau", "biryani", "meal")


def _meals(conn: Connection, destination_id: int, currency: str, adults: int, kids: int) -> dict[str, int]:
    """A rough lunch and dinner for the whole group, from the local prices we show travellers.
    Kids count as half. Empty when we have no meal prices in the trip's currency."""
    info = conn.execute("SELECT local_info FROM destinations WHERE id = %s", (destination_id,)).fetchone()["local_info"] or {}
    if isinstance(info, str):
        info = json.loads(info)
    mids = sorted(
        (r["low"] + r["high"]) / 2
        for s in info.get("prices", [])
        for r in s.get("rows", [])
        if isinstance(r.get("low"), int | float)
        and isinstance(r.get("high"), int | float)
        and any(w in str(r.get("item", "")).lower() for w in MEAL_WORDS)
    )
    if not mids:
        return {}
    meal = mids[len(mids) // 2]
    if currency == info.get("currency"):
        per = meal
    elif currency == "USD" and info.get("usd_rate"):
        per = meal * float(info["usd_rate"])
    else:
        return {}
    people = adults + kids / 2
    return {"lunch": round(per * people * 100), "dinner": round(per * 1.5 * people * 100)}


@router.get("", response_model=list[TripOut])
def my_trips(conn: Conn, user: VerifiedUser) -> list[dict]:
    """Upcoming and current trips first (soonest first), then trips with no dates, then past trips."""
    return conn.execute(
        f"""SELECT {_TRIP_COLS} {_TRIP_FROM} WHERE t.user_id = %s
            ORDER BY CASE WHEN t.end_date >= current_date THEN 0 WHEN t.start_date IS NULL THEN 1 ELSE 2 END,
                     CASE WHEN t.end_date >= current_date THEN t.start_date END,
                     t.start_date DESC NULLS LAST, t.created_at DESC""",
        (user["id"],),
    ).fetchall()


@router.post("", response_model=TripDetail, status_code=status.HTTP_201_CREATED)
def create_trip(body: TripIn, conn: Conn, user: VerifiedUser) -> dict:
    dest = conn.execute("SELECT id FROM destinations WHERE slug = %s AND status <> 'draft'", (body.destination_slug,)).fetchone()
    if dest is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    if conn.execute("SELECT count(*) AS n FROM trips WHERE user_id = %s", (user["id"],)).fetchone()["n"] >= 50:
        raise api_error(status.HTTP_409_CONFLICT, "too_many_trips", "You have 50 trips. Delete an old one first.")
    days = (body.end_date - body.start_date).days + 1 if body.start_date and body.end_date else (body.day_count or 4)
    new = conn.execute(
        """INSERT INTO trips (user_id, destination_id, start_date, end_date, day_count, adults, kids)
           VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        (user["id"], dest["id"], body.start_date, body.end_date, days, body.adults, body.kids),
    ).fetchone()
    return trip_detail(conn, new["id"], user)


@router.get("/{trip_id}", response_model=TripDetail)
def get_trip(trip_id: UUID, conn: Conn, user: VerifiedUser) -> dict:
    _own(conn, trip_id, user)
    return trip_detail(conn, trip_id, user)


@router.patch("/{trip_id}", response_model=TripDetail)
def update_trip(trip_id: UUID, body: TripUpdate, conn: Conn, user: VerifiedUser) -> dict:
    _own(conn, trip_id, user)
    fields = body.model_dump(exclude_unset=True)
    if "start_date" in fields and fields["start_date"] is not None:
        fields["day_count"] = (fields["end_date"] - fields["start_date"]).days + 1
    elif "day_count" in fields:
        dated = conn.execute("SELECT start_date FROM trips WHERE id = %s", (trip_id,)).fetchone()["start_date"]
        if dated is not None and "start_date" not in fields:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_dates", "Change the dates to change the length of this trip.")
    fields = {k: v for k, v in fields.items() if v is not None or k in ("start_date", "end_date")}
    if fields:
        sets = ", ".join(f"{k} = %({k})s" for k in fields)
        conn.execute(f"UPDATE trips SET {sets} WHERE id = %(id)s", {**fields, "id": trip_id})
    return trip_detail(conn, trip_id, user)


@router.post("/{trip_id}/save-memory", response_model=TripDetail)
def save_trip_memory(trip_id: UUID, conn: Conn, user: VerifiedUser) -> dict:
    """Save the whole trip to Memories. Only once the trip is over (or on its last day)."""
    _own(conn, trip_id, user)
    trip = conn.execute("SELECT end_date FROM trips WHERE id = %s", (trip_id,)).fetchone()
    if trip["end_date"] is None or trip["end_date"] > date.today():
        raise api_error(status.HTTP_409_CONFLICT, "trip_not_over", "You can save the trip once it is over.")
    has_any = conn.execute("SELECT 1 FROM memories WHERE trip_id = %s LIMIT 1", (trip_id,)).fetchone()
    if not has_any:
        raise api_error(status.HTTP_409_CONFLICT, "nothing_to_save", "Add a photo or a few words for at least one day first.")
    conn.execute("UPDATE trips SET memory_saved_at = COALESCE(memory_saved_at, now()) WHERE id = %s", (trip_id,))
    return trip_detail(conn, trip_id, user)


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trip(trip_id: UUID, conn: Conn, user: VerifiedUser) -> None:
    _own(conn, trip_id, user)
    conn.execute("DELETE FROM trips WHERE id = %s", (trip_id,))


# ---------- plan items ----------
def _check_day(trip: dict, day: int) -> None:
    if day >= trip["day_count"]:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_day", f"This trip has {trip['day_count']} days.")


@router.post("/{trip_id}/items", response_model=TripDetail, status_code=status.HTTP_201_CREATED)
def add_item(trip_id: UUID, body: PlanItemIn, conn: Conn, user: VerifiedUser) -> dict:
    trip = _own(conn, trip_id, user)
    _check_day(trip, body.day)
    if conn.execute("SELECT count(*) AS n FROM plan_items WHERE trip_id = %s", (trip_id,)).fetchone()["n"] >= 300:
        raise api_error(status.HTTP_409_CONFLICT, "plan_full", "This plan is full.")
    cost = body.cost_cents or 0
    estimated = False
    kind = body.kind
    if body.business_id is not None:
        biz = conn.execute(
            """SELECT b.kind, romoa_is_stay(b.kind) AS is_stay,
                      (SELECT min(e.price_cents) FROM extras e WHERE e.business_id = b.id AND e.is_active) AS price
               FROM businesses b WHERE b.id = %s AND b.status = 'verified' AND b.destination_id = %s""",
            (body.business_id, trip["destination_id"]),
        ).fetchone()
        if biz is None:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_reference", "That place isn't in this trip's destination.")
        if not biz["is_stay"]:
            kind = "photo" if biz["kind"] == "photographer" and body.kind == "photo" else "service"
            if body.cost_cents is None:
                cost, estimated = biz["price"] or 0, bool(biz["price"])
        else:
            kind = "stay"
    if body.place_id is not None:
        place = conn.execute(
            "SELECT kind FROM places WHERE id = %s AND destination_id = %s", (body.place_id, trip["destination_id"])
        ).fetchone()
        if place is None:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_reference", "That place isn't in this trip's destination.")
        kind = place["kind"]
    conn.execute(
        """INSERT INTO plan_items (trip_id, day, at, title, note, kind, business_id, place_id, cost_cents, cost_estimated)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
        (trip_id, body.day, body.at, body.title, body.note, kind, body.business_id, body.place_id, cost, estimated),
    )
    return trip_detail(conn, trip_id, user)


@router.patch("/{trip_id}/items/{item_id}", response_model=TripDetail)
def update_item(trip_id: UUID, item_id: int, body: PlanItemUpdate, conn: Conn, user: VerifiedUser) -> dict:
    trip = _own(conn, trip_id, user)
    if conn.execute("SELECT 1 FROM plan_items WHERE id = %s AND trip_id = %s", (item_id, trip_id)).fetchone() is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "item_not_found", "That plan item is gone.")
    fields = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    if "day" in fields:
        _check_day(trip, fields["day"])
    done = fields.pop("done", None)
    sets = [f"{k} = %({k})s" for k in fields]
    if "cost_cents" in fields:
        sets.append("cost_estimated = false")
    if done is not None:
        sets.append("done_at = CASE WHEN %(done)s THEN coalesce(done_at, now()) END")
    if sets:
        conn.execute(f"UPDATE plan_items SET {', '.join(sets)} WHERE id = %(id)s", {**fields, "done": done, "id": item_id})
    return trip_detail(conn, trip_id, user)


@router.delete("/{trip_id}/items/{item_id}", response_model=TripDetail)
def delete_item(trip_id: UUID, item_id: int, conn: Conn, user: VerifiedUser) -> dict:
    _own(conn, trip_id, user)
    conn.execute("DELETE FROM plan_items WHERE id = %s AND trip_id = %s", (item_id, trip_id))
    return trip_detail(conn, trip_id, user)


# ---------- plan a day for me ----------
def _has(text: str, *words: str) -> bool:
    return any(w in text for w in words)


def suggest_day(
    prompt: str,
    needs: list[str],
    kids: int,
    places: list[dict],
    services: list[dict],
    used_places: set[int] | None = None,
    used_services: set | None = None,
) -> list[dict]:
    """Turn a short description into a day plan using this destination's places and services.

    Simple word matching, so it is fast, free and predictable. Every item can be edited afterwards.
    Pass the same used_* sets for several days so a place isn't suggested twice in one trip.
    """
    text = prompt.lower()
    used_places = set() if used_places is None else used_places
    used_services = set() if used_services is None else used_services
    out: list[dict] = []

    def place(kinds: tuple[str, ...], tags: tuple[str, ...] = ()) -> dict | None:
        for p in places:
            if p["id"] in used_places or p["kind"] not in kinds:
                continue
            if tags and p["tag"] not in tags:
                continue
            used_places.add(p["id"])
            return p
        return None

    def service(kinds: tuple[str, ...], prefer: tuple[str, ...] = ()) -> dict | None:
        """The best unused service of these kinds; ones whose name or line mentions a `prefer` word come first."""
        free = [s for s in services if s["id"] not in used_services and s["kind"] in kinds]
        match = [s for s in free if any(w in f"{s['name']} {s['tagline']}".lower() for w in prefer)]
        pick = (match or free or [None])[0]
        if pick:
            used_services.add(pick["id"])
        return pick

    def add_place(at: time, p: dict | None) -> None:
        if p:
            note = " · ".join(x for x in (p["note"], f"best {p['best_time']}" if p["best_time"] else "") if x)
            out.append(
                {
                    "at": at,
                    "title": p["name"],
                    "note": f"Suggested · {note}"[:200],
                    "kind": p["kind"],
                    "place_id": p["id"],
                    "business_id": None,
                }
            )

    def add_service(at: time, s: dict | None) -> None:
        if s:
            note = " · ".join(x for x in (s["tagline"], s["duration_label"]) if x)
            out.append(
                {
                    "at": at,
                    "title": s["name"],
                    "note": f"Suggested · {note}"[:200],
                    "kind": "service",
                    "place_id": None,
                    "business_id": s["id"],
                }
            )

    family = kids > 0 or "kids" in needs or _has(text, "kid", "child", "family", "baby", "toddler")

    # Morning
    if _has(text, "beach", "swim", "sea", "sand", "ocean"):
        add_place(time(7, 30), place(("photo", "todo"), ("Beaches",)))
    if _has(text, "culture", "history", "old town", "fort", "temple", "museum", "heritage"):
        add_place(time(9, 30), place(("todo", "photo"), ("Culture",)))
    if _has(text, "adventure", "snorkel", "dive", "reef", "island", "hike"):
        add_place(time(9, 30), place(("todo",), ("Adventure",)))
    if _has(text, "nature", "park", "garden", "quiet", "calm", "peace"):
        add_place(time(10, 30), place(("quiet",)))
    if _has(text, "walk", "guide", "tour") and not _has(text, "boat", "dhow"):
        add_service(time(10, 0), service(("guide",), ("walk", "town", "history", "market")))
    if family:
        out.append(
            {
                "at": time(11, 30),
                "title": "Pool or play time",
                "note": "Suggested · a slow hour for the kids",
                "kind": "own",
                "place_id": None,
                "business_id": None,
            }
        )

    # Lunch
    lunch = (
        "Halal lunch nearby"
        if "halal" in needs or _has(text, "halal")
        else "Vegan lunch nearby"
        if "vegan" in needs or _has(text, "vegan")
        else "Lunch near your stay"
    )
    out.append(
        {
            "at": time(13, 0),
            "title": lunch,
            "note": "Suggested · keep it close and easy",
            "kind": "own",
            "meal": "lunch",
            "place_id": None,
            "business_id": None,
        }
    )

    # Afternoon
    if _has(text, "spa", "massage", "relax", "rest", "wellness"):
        add_service(time(15, 0), service(("spa", "beauty")))
    if _has(text, "boat", "dhow", "cruise", "sail"):
        add_service(time(16, 30), service(("guide",), ("boat", "dhow", "cruise", "sail", "sunset")))
    if _has(text, "driver", "car", "drive", "day trip"):
        add_service(time(9, 0), service(("driver",)))
    if _has(text, "photographer", "shoot", "portrait"):
        add_service(time(17, 30), service(("photographer",)))
    if _has(text, "photo", "sunset", "golden", "view", "sunrise"):
        add_place(time(18, 0), place(("photo",)))

    # Evening
    if _has(text, "chef", "cook", "dinner at", "home dinner"):
        add_service(time(19, 30), service(("chef",)))
    else:
        out.append(
            {
                "at": time(19, 30),
                "title": "Dinner and an early night" if family else "Dinner",
                "note": "Suggested · book ahead at weekends",
                "kind": "own",
                "meal": "dinner",
                "place_id": None,
                "business_id": None,
            }
        )

    # If nothing matched, fill the day with the best-known places.
    if not any(i["place_id"] or i["business_id"] for i in out):
        add_place(time(9, 0), place(("todo", "photo")))
        add_place(time(16, 0), place(("quiet",)))
        add_place(time(18, 0), place(("photo",)))
    return sorted(out, key=lambda i: i["at"])


def _planning(conn: Connection, trip: dict, user: dict) -> dict:
    """What the planner can pick from: this destination's places and services, and who is travelling."""
    kids = conn.execute("SELECT kids FROM trips WHERE id = %s", (trip["id"],)).fetchone()["kids"]
    places = conn.execute(
        "SELECT id, kind, tag, name, note, best_time FROM places WHERE destination_id = %s ORDER BY id", (trip["destination_id"],)
    ).fetchall()
    slug = conn.execute("SELECT slug FROM destinations WHERE id = %s", (trip["destination_id"],)).fetchone()["slug"]
    services = conn.execute(
        "SELECT id, kind, name, tagline, duration_label, from_price_cents FROM search_services(%s, %s::text[])",
        (slug, list(user["needs"])),
    ).fetchall()
    t = conn.execute("SELECT adults, kids FROM trips WHERE id = %s", (trip["id"],)).fetchone()
    meals = _meals(conn, trip["destination_id"], _currency(conn, trip["destination_id"]), t["adults"], t["kids"])
    return {
        "kids": kids,
        "places": places,
        "services": services,
        "prices": {sv["id"]: sv["from_price_cents"] or 0 for sv in services},
        "meals": meals,
    }


def _cost(item: dict, ctx: dict) -> int:
    """Romoa's estimate for one suggestion: a service's "from" price, or a meal for the group."""
    if item["business_id"] and item["kind"] == "service":
        return ctx["prices"].get(item["business_id"], 0)
    return ctx["meals"].get(item.get("meal", ""), 0)


def _insert(conn: Connection, trip_id: UUID, day: int, items: list[dict], ctx: dict) -> None:
    taken = {
        (r["title"], r["at"])
        for r in conn.execute("SELECT title, at FROM plan_items WHERE trip_id = %s AND day = %s", (trip_id, day)).fetchall()
    }
    for item in items:
        if (item["title"], item["at"]) in taken:
            continue
        conn.execute(
            """INSERT INTO plan_items (trip_id, day, at, title, note, kind, business_id, place_id, cost_cents, cost_estimated, suggested)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, true)""",
            (
                trip_id,
                day,
                item["at"],
                item["title"],
                item["note"],
                item["kind"],
                item["business_id"],
                item["place_id"],
                _cost(item, ctx),
                _cost(item, ctx) > 0,
            ),
        )


@router.post("/{trip_id}/plan-day", response_model=TripDetail)
def plan_day(trip_id: UUID, body: PlanDayIn, conn: Conn, user: VerifiedUser) -> dict:
    """Fill one day from a short description ("a calm beach day with the kids and sunset photos").

    With replace, Romoa's earlier suggestions for that day are removed first (your own plans stay).
    """
    trip = _own(conn, trip_id, user)
    _check_day(trip, body.day)
    ctx = _planning(conn, trip, user)
    if body.replace:
        conn.execute("DELETE FROM plan_items WHERE trip_id = %s AND day = %s AND suggested", (trip_id, body.day))
    used = {
        r["place_id"]
        for r in conn.execute(
            "SELECT place_id FROM plan_items WHERE trip_id = %s AND place_id IS NOT NULL AND day <> %s", (trip_id, body.day)
        )
    }
    items = suggest_day(body.prompt, list(user["needs"]), ctx["kids"], ctx["places"], ctx["services"], used_places=used)
    _insert(conn, trip_id, body.day, items, ctx)
    return trip_detail(conn, trip_id, user)


THEME = {
    "beach": "beach swim sea",
    "culture": "culture history old town",
    "food": "local food lunch",
    "spa": "spa relax massage",
    "adventure": "adventure snorkel boat dhow",
    "photo": "photo sunset golden",
    "shopping": "walk guide market",
}
PACE = {"relaxed": 3, "balanced": 4, "full": 6}


def _trim(items: list[dict], limit: int) -> list[dict]:
    """Keep the day to `limit` things: places and services first, then meals and rest."""
    ranked = sorted(items, key=lambda i: (0 if (i["place_id"] or i["business_id"]) else 1, i["at"]))
    return sorted(ranked[:limit], key=lambda i: i["at"])


@router.post("/{trip_id}/plan-trip", response_model=TripDetail)
def plan_trip(trip_id: UUID, body: PlanTripIn, conn: Conn, user: VerifiedUser) -> dict:
    """Plan every day of the trip from what you like and how full you want the days.

    Romoa's earlier suggestions are replaced; anything you added yourself stays.
    """
    trip = _own(conn, trip_id, user)
    ctx = _planning(conn, trip, user)
    conn.execute("DELETE FROM plan_items WHERE trip_id = %s AND suggested", (trip_id,))
    detail = trip_detail(conn, trip_id, user)
    stay = next((b for b in detail["bookings"] if b["status"] not in ("cancelled", "refunded", "expired")), None)
    times = (
        conn.execute("SELECT check_in_time, check_out_time FROM businesses WHERE id = %s", (stay["business_id"],)).fetchone()
        if stay
        else {"check_in_time": time(14, 0), "check_out_time": time(11, 0)}
    )
    days = trip["day_count"]
    likes = list(dict.fromkeys(body.likes)) or ["beach", "culture", "food"]
    limit = PACE[body.pace]
    used_places: set[int] = {
        r["place_id"] for r in conn.execute("SELECT place_id FROM plan_items WHERE trip_id = %s AND place_id IS NOT NULL", (trip_id,))
    }
    used_services: set = set()

    for d in range(days):
        if days > 1 and d == 0:
            prompt = " ".join(["arrival", "calm"] + (["sunset photo"] if {"photo", "beach"} & set(likes) else []))
            items = suggest_day(prompt, list(user["needs"]), ctx["kids"], ctx["places"], ctx["services"], used_places, used_services)
            items = [i for i in items if i["at"] >= time(15, 0) or i["kind"] == "own" and i["at"] >= time(13, 0)]
            items.insert(
                0,
                {
                    "at": times["check_in_time"],
                    "title": f"Check in at {stay['business_name']}" if stay else "Arrive and check in",
                    "note": "Suggested · settle in and rest",
                    "kind": "stay",
                    "place_id": None,
                    "business_id": stay["business_id"] if stay else None,
                },
            )
            items = _trim(items, max(2, limit - 1))
        elif days > 1 and d == days - 1:
            items = suggest_day(
                "quiet calm park", list(user["needs"]), ctx["kids"], ctx["places"], ctx["services"], used_places, used_services
            )
            items = [i for i in items if i["at"] <= time(11, 0) and i["kind"] != "own"][:1]
            items.append(
                {
                    "at": times["check_out_time"],
                    "title": "Check out",
                    "note": f"Suggested · {stay['business_name']}" if stay else "Suggested · leave time for the airport",
                    "kind": "stay",
                    "place_id": None,
                    "business_id": stay["business_id"] if stay else None,
                }
            )
        else:
            theme = likes[(d - (1 if days > 1 else 0)) % len(likes)]
            prompt = f"{THEME.get(theme, theme)} {body.prompt}"
            items = _trim(
                suggest_day(prompt, list(user["needs"]), ctx["kids"], ctx["places"], ctx["services"], used_places, used_services), limit
            )
        _insert(conn, trip_id, d, items, ctx)
    return trip_detail(conn, trip_id, user)
