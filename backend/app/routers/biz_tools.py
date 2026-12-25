"""Business tools: a calendar per room, deals, updates to travellers, views & bookings (with nearby places
compared), and the money page that shows what Romoa holds, what is ready and what was paid."""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, status
from psycopg import Connection

from ..deps import BusinessUser, Conn, api_error
from ..schemas import (
    CalendarOut,
    DealOut,
    DealsIn,
    InsightsOut,
    MoneyOut,
    Pricing,
    RoomClosedIn,
    UpdateIn,
    UpdateOut,
)
from .business import EARN_SQL, _earned, _friday_after, _mask, _own_listing

router = APIRouter(prefix="/business", tags=["business tools"])

# ---------- shared bits ----------
DEAL_DEFAULTS = {"long_stay": (15, 7), "early_bird": (10, 60), "last_minute": (20, 3)}
LIVE_BOOKING = "(bk.status IN ('held', 'checked_in', 'completed') OR (bk.status = 'pending_payment' AND bk.expires_at > now()))"
# Money for a booking stays with Romoa while a dispute, or a complaint from the guest, is open.
HELD_BACK = """(EXISTS (SELECT 1 FROM disputes dp WHERE dp.booking_id = bk.id AND dp.status IN ('open', 'answered'))
  OR EXISTS (SELECT 1 FROM help_tickets h WHERE h.booking_ref = bk.ref AND h.mode = 'complaint' AND h.status = 'open'
             AND h.user_id = bk.traveller_id))"""


def deal_label(kind: str, pct: int, rule: int) -> str:
    if kind == "long_stay":
        return f"−{pct}% for {rule}+ nights"
    return f"Early bird −{pct}%" if kind == "early_bird" else f"Last minute −{pct}%"


def stay_deals(conn: Connection, business_id: UUID) -> list[dict]:
    """Deals that are on, for the traveller's stay page."""
    rows = conn.execute(
        "SELECT kind, pct, rule FROM business_deals WHERE business_id = %s AND is_on ORDER BY pct DESC, kind", (business_id,)
    ).fetchall()
    return [{**r, "label": deal_label(r["kind"], r["pct"], r["rule"])} for r in rows]


def stay_updates(conn: Connection, business_id: UUID, count_seen: bool) -> list[dict]:
    """Live updates for the stay page. "Fully booked" comes first, with the next free night."""
    rows = conn.execute(
        """SELECT id, kind, body, full_from, full_to, created_at, show_until,
                  CASE WHEN kind = 'full' THEN full_to + 1 END AS next_free
           FROM business_updates
           WHERE business_id = %s AND ended_at IS NULL AND show_until >= current_date
             AND (kind <> 'full' OR full_to >= current_date)
           ORDER BY kind = 'full' DESC, kind = 'closed' DESC, created_at DESC LIMIT 6""",
        (business_id,),
    ).fetchall()
    if count_seen and rows:
        conn.execute("UPDATE business_updates SET seen = seen + 1 WHERE id = ANY(%s)", ([r["id"] for r in rows],))
    return rows


def count_seen(conn: Connection, rows: list[dict], source: str) -> None:
    """Count that these places were shown in a list (search, explore, map)."""
    ids = list({r["id"] for r in rows if r.get("id")})
    if not ids:
        return
    conn.execute(
        """INSERT INTO business_views (business_id, source, seen) SELECT unnest(%s::uuid[]), %s, 1
           ON CONFLICT (business_id, day, source) DO UPDATE SET seen = business_views.seen + 1""",
        (ids, source),
    )


def count_opened(conn: Connection, business_id: UUID, source: str) -> None:
    conn.execute(
        """INSERT INTO business_views (business_id, source, opened) VALUES (%s, %s, 1)
           ON CONFLICT (business_id, day, source) DO UPDATE SET opened = business_views.opened + 1""",
        (business_id, source),
    )


def _month(month: str | None) -> date:
    return date.fromisoformat(f"{month}-01") if month else date.today().replace(day=1)


def _next_month(first: date) -> date:
    return (first + timedelta(days=32)).replace(day=1)


def _own_room(conn: Connection, room_id: UUID, user: dict) -> dict:
    room = conn.execute("SELECT r.id, r.business_id, r.units FROM rooms r WHERE r.id = %s", (room_id,)).fetchone()
    if room is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "room_not_found", "Room not found.")
    _own_listing(conn, room["business_id"], user)
    return room


# ---------- calendar ----------
@router.get("/calendar", response_model=CalendarOut)
def calendar(
    user: BusinessUser,
    conn: Conn,
    listing_id: UUID,
    room_id: UUID | None = None,
    month: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}$")] = None,
) -> dict:
    _own_listing(conn, listing_id, user)
    biz = conn.execute(
        "SELECT id, currency, weekend_pct, season_pct, season_from, season_to FROM businesses WHERE id = %s", (listing_id,)
    ).fetchone()
    rooms = conn.execute(
        "SELECT id, name, price_cents, units FROM rooms WHERE business_id = %s AND is_active ORDER BY price_cents, name", (listing_id,)
    ).fetchall()
    room = next((r for r in rooms if r["id"] == room_id), rooms[0] if rooms else None)
    first = _month(month)
    end = _next_month(first)
    today = date.today()
    pricing = {k: biz[k] for k in ("weekend_pct", "season_pct", "season_from", "season_to")}
    out = {"listing_id": listing_id, "currency": biz["currency"], "rooms": rooms, "room_id": room["id"] if room else None,
           "month": f"{first:%Y-%m}", "days": [], "booked": 0, "empty": 0, "closed": 0, "pricing": pricing}
    if room is None:
        return out

    prices = {
        r["d"]: r["p"]
        for r in conn.execute(
            """SELECT d::date AS d, romoa_night_price(%s, d::date, %s, %s, %s, %s) AS p
               FROM generate_series(%s::date, %s::date - 1, interval '1 day') d""",
            (room["price_cents"], biz["weekend_pct"], biz["season_pct"], biz["season_from"], biz["season_to"], first, end),
        )
    }
    bookings = conn.execute(
        f"""SELECT bk.id, bk.check_in, bk.check_out, u.full_name, u.needs FROM bookings bk JOIN users u ON u.id = bk.traveller_id
            WHERE bk.room_id = %s AND bk.check_in < %s AND bk.check_out > %s AND {LIVE_BOOKING}
            ORDER BY bk.check_in""",
        (room["id"], end, first),
    ).fetchall()
    room_closed = {r["day"] for r in conn.execute("SELECT day FROM room_closed WHERE room_id = %s AND day >= %s AND day < %s", (room["id"], first, end))}
    place_closed = {r["day"] for r in conn.execute("SELECT day FROM business_closed WHERE business_id = %s AND day >= %s AND day < %s", (listing_id, first, end))}
    full = conn.execute(
        "SELECT full_from, full_to FROM business_updates WHERE business_id = %s AND kind = 'full' AND ended_at IS NULL AND full_from < %s AND full_to >= %s",
        (listing_id, end, first),
    ).fetchall()

    d = first
    while d < end:
        on = [b for b in bookings if b["check_in"] <= d < b["check_out"]]
        cell = {"day": d, "price_cents": prices.get(d, room["price_cents"]), "state": "empty"}
        if on and len(on) >= room["units"]:
            b = on[0]
            cell |= {"state": "booked", "guest_name": b["full_name"], "booking_id": b["id"], "first": b["check_in"] == d or d == first,
                     "nights": (b["check_out"] - b["check_in"]).days, "check_in": b["check_in"], "check_out": b["check_out"], "needs": b["needs"]}
            out["booked"] += 1
        elif d in place_closed:
            cell["state"] = "place_closed"
            out["closed"] += 1
        elif any(f["full_from"] <= d <= f["full_to"] for f in full):
            cell["state"] = "full"
        elif d in room_closed:
            cell["state"] = "closed"
            out["closed"] += 1
        elif d < today:
            cell["state"] = "past"
        else:
            out["empty"] += 1
        out["days"].append(cell)
        d += timedelta(days=1)
    return out


@router.put("/rooms/{room_id}/closed", status_code=status.HTTP_204_NO_CONTENT)
def set_room_closed(room_id: UUID, body: RoomClosedIn, user: BusinessUser, conn: Conn) -> None:
    room = _own_room(conn, room_id, user)
    if body.day < date.today():
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_dates", "That night has already passed.")
    if body.closed:
        taken = conn.execute(
            f"SELECT count(*)::int AS n FROM bookings bk WHERE bk.room_id = %s AND bk.check_in <= %s AND bk.check_out > %s AND {LIVE_BOOKING}",
            (room_id, body.day, body.day),
        ).fetchone()["n"]
        if taken >= room["units"]:
            raise api_error(status.HTTP_409_CONFLICT, "night_booked", "A guest is booked that night. Closing it would not cancel their booking.")
        conn.execute("INSERT INTO room_closed (room_id, day) VALUES (%s, %s) ON CONFLICT DO NOTHING", (room_id, body.day))
    else:
        conn.execute("DELETE FROM room_closed WHERE room_id = %s AND day = %s", (room_id, body.day))


@router.put("/listings/{listing_id}/pricing", response_model=Pricing)
def set_pricing(listing_id: UUID, body: Pricing, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    return conn.execute(
        """UPDATE businesses SET weekend_pct = %s, season_pct = %s, season_from = %s, season_to = %s WHERE id = %s
           RETURNING weekend_pct, season_pct, season_from, season_to""",
        (body.weekend_pct, body.season_pct, body.season_from, body.season_to, listing_id),
    ).fetchone()


# ---------- deals ----------
def _deals(conn: Connection, listing_id: UUID) -> list[dict]:
    saved = {r["kind"]: r for r in conn.execute("SELECT kind, is_on, pct, rule FROM business_deals WHERE business_id = %s", (listing_id,))}
    used = {
        r["deal_kind"]: r["n"]
        for r in conn.execute(
            """SELECT deal_kind, count(*)::int AS n FROM bookings
               WHERE business_id = %s AND deal_kind <> '' AND status IN ('held', 'checked_in', 'completed')
                 AND created_at >= date_trunc('month', now()) GROUP BY deal_kind""",
            (listing_id,),
        )
    }
    out = []
    for kind, (pct, rule) in DEAL_DEFAULTS.items():
        row = saved.get(kind) or {"kind": kind, "is_on": False, "pct": pct, "rule": rule}
        out.append({**row, "label": deal_label(kind, row["pct"], row["rule"]), "used": used.get(kind, 0)})
    return out


@router.get("/listings/{listing_id}/deals", response_model=list[DealOut])
def get_deals(listing_id: UUID, user: BusinessUser, conn: Conn) -> list[dict]:
    _own_listing(conn, listing_id, user)
    return _deals(conn, listing_id)


@router.put("/listings/{listing_id}/deals", response_model=list[DealOut])
def put_deals(listing_id: UUID, body: DealsIn, user: BusinessUser, conn: Conn) -> list[dict]:
    _own_listing(conn, listing_id, user)
    for d in body.deals:
        if d.kind == "long_stay" and d.rule > 60:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_deal", "A long stay can start at up to 60 nights.")
        if d.kind == "last_minute" and d.rule > 30:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_deal", "Last minute can start up to 30 days before.")
        conn.execute(
            """INSERT INTO business_deals (business_id, kind, is_on, pct, rule) VALUES (%s, %s, %s, %s, %s)
               ON CONFLICT (business_id, kind) DO UPDATE SET is_on = EXCLUDED.is_on, pct = EXCLUDED.pct, rule = EXCLUDED.rule, updated_at = now()""",
            (listing_id, d.kind, d.is_on, d.pct, d.rule),
        )
    return _deals(conn, listing_id)


# ---------- updates ----------
_CONTACT = re.compile(r"(\d[\d\s().-]{7,}\d)|(https?://|www\.)|(\S+@\S+\.\S+)", re.I)
UPDATE_COLS = """id, kind, body, full_from, full_to, show_until, notify, seen, created_at,
  (ended_at IS NULL AND show_until >= current_date AND (kind <> 'full' OR full_to >= current_date)) AS live"""


@router.get("/listings/{listing_id}/updates", response_model=list[UpdateOut])
def list_updates(listing_id: UUID, user: BusinessUser, conn: Conn) -> list[dict]:
    _own_listing(conn, listing_id, user)
    return conn.execute(
        f"SELECT {UPDATE_COLS} FROM business_updates WHERE business_id = %s ORDER BY created_at DESC LIMIT 30", (listing_id,)
    ).fetchall()


@router.post("/listings/{listing_id}/updates", response_model=UpdateOut, status_code=status.HTTP_201_CREATED)
def post_update(listing_id: UUID, body: UpdateIn, user: BusinessUser, conn: Conn) -> dict:
    _own_listing(conn, listing_id, user)
    if _CONTACT.search(body.body):
        raise api_error(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "contact_in_update",
            "Keep phone numbers, emails and links out of updates. Travellers book and pay in Romoa.",
        )
    if body.kind == "full" and body.full_to < date.today():
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_dates", "Those dates have already passed.")
    recent = conn.execute(
        "SELECT count(*)::int AS n FROM business_updates WHERE business_id = %s AND created_at > now() - interval '1 day'", (listing_id,)
    ).fetchone()["n"]
    if recent >= 10:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_updates", "That's a lot of updates for one day. Try again tomorrow.")
    until = max(date.today() + timedelta(days=body.days), body.full_to or date.today())
    return conn.execute(
        f"""INSERT INTO business_updates (business_id, kind, body, full_from, full_to, show_until, notify)
            VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING {UPDATE_COLS}""",
        (listing_id, body.kind, body.body, body.full_from, body.full_to, until, body.notify),
    ).fetchone()


@router.post("/updates/{update_id}/end", response_model=UpdateOut)
def end_update(update_id: int, user: BusinessUser, conn: Conn) -> dict:
    row = conn.execute("SELECT business_id FROM business_updates WHERE id = %s", (update_id,)).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "update_not_found", "Update not found.")
    _own_listing(conn, row["business_id"], user)
    return conn.execute(
        f"UPDATE business_updates SET ended_at = COALESCE(ended_at, now()) WHERE id = %s RETURNING {UPDATE_COLS}", (update_id,)
    ).fetchone()


# ---------- views & bookings ----------
def _scale(values: list[float], v: float) -> int:
    lo, hi = min(values), max(values)
    return 50 if hi == lo else round((v - lo) / (hi - lo) * 100)


@router.get("/insights", response_model=InsightsOut)
def insights(user: BusinessUser, conn: Conn, listing_id: UUID, period: Literal["this", "last"] = "this") -> dict:
    _own_listing(conn, listing_id, user)
    today = date.today()
    this_first = today.replace(day=1)
    if period == "this":
        start, end = this_first, today + timedelta(days=1)
        prev_start, prev_end = (this_first - timedelta(days=1)).replace(day=1), this_first
    else:
        end = this_first
        start = (this_first - timedelta(days=1)).replace(day=1)
        prev_end = start
        prev_start = (start - timedelta(days=1)).replace(day=1)

    def views(a: date, b: date) -> dict:
        return conn.execute(
            """SELECT COALESCE(sum(seen), 0)::int AS seen, COALESCE(sum(opened), 0)::int AS opened FROM business_views
               WHERE business_id = %s AND day >= %s AND day < %s""",
            (listing_id, a, b),
        ).fetchone()

    v, pv = views(start, end), views(prev_start, prev_end)
    saved = conn.execute(
        "SELECT count(*)::int AS n FROM saved_businesses WHERE business_id = %s AND created_at >= %s AND created_at < %s",
        (listing_id, start, end),
    ).fetchone()["n"]
    booked = conn.execute(
        """SELECT count(*)::int AS n FROM bookings WHERE business_id = %s AND created_at >= %s AND created_at < %s
             AND status IN ('held', 'checked_in', 'completed', 'cancelled')""",
        (listing_id, start, end),
    ).fetchone()["n"]
    change = round((v["opened"] - pv["opened"]) / pv["opened"] * 100) if pv["opened"] else None

    daily = {
        r["day"]: r["n"]
        for r in conn.execute(
            "SELECT day, sum(opened)::int AS n FROM business_views WHERE business_id = %s AND day > %s GROUP BY day",
            (listing_id, today - timedelta(days=14)),
        )
    }
    days = [{"day": today - timedelta(days=i), "opened": daily.get(today - timedelta(days=i), 0)} for i in range(13, -1, -1)]

    src = conn.execute(
        """SELECT source, sum(opened)::int AS opened, sum(seen)::int AS seen FROM business_views
           WHERE business_id = %s AND day >= %s AND day < %s GROUP BY source""",
        (listing_id, start, end),
    ).fetchall()
    field = "opened" if sum(r["opened"] for r in src) else "seen"
    total = sum(r[field] for r in src)
    sources = sorted(({"source": r["source"], "pct": round(r[field] / total * 100)} for r in src if r[field]), key=lambda x: -x["pct"]) if total else []

    # Places like this one, in the same destination: stays with stays, services with services.
    me = conn.execute("SELECT destination_id, kind, needs_supported, romoa_is_stay(kind) AS stay FROM businesses WHERE id = %s", (listing_id,)).fetchone()
    stats = conn.execute(
        """SELECT b.id,
                  (SELECT min(r.price_cents) FROM rooms r WHERE r.business_id = b.id AND r.is_active) AS price,
                  (SELECT avg(v.rating)::float8 FROM reviews v WHERE v.business_id = b.id) AS rating,
                  (SELECT avg(extract(epoch FROM (bk.accepted_at - bk.created_at)) / 3600)::float8 FROM bookings bk
                   WHERE bk.business_id = b.id AND bk.accepted_at IS NOT NULL AND bk.created_at > now() - interval '90 days') AS answer,
                  (SELECT count(*)::int FROM business_photos p WHERE p.business_id = b.id) AS photos,
                  (SELECT COALESCE(sum(LEAST(bk.check_out, current_date) - GREATEST(bk.check_in, current_date - 30)), 0)::float8
                   FROM bookings bk WHERE bk.business_id = b.id AND bk.status IN ('held', 'checked_in', 'completed')
                     AND bk.check_in < current_date AND bk.check_out > current_date - 30)
                  / NULLIF((SELECT sum(r.units) FROM rooms r WHERE r.business_id = b.id AND r.is_active) * 30, 0) * 100 AS booked
           FROM businesses b
           WHERE (b.id = %(id)s OR (b.status = 'verified' AND b.destination_id = %(dest)s AND romoa_is_stay(b.kind) = %(stay)s))""",
        {"id": listing_id, "dest": me["destination_id"], "stay": me["stay"]},
    ).fetchall()
    mine = next(s for s in stats if str(s["id"]) == str(listing_id))
    peers = [s for s in stats if str(s["id"]) != str(listing_id)]
    area = conn.execute("SELECT name FROM destinations WHERE id = %s", (me["destination_id"],)).fetchone() if me["destination_id"] else None
    compare = []
    if len(peers) >= 2:
        cur = conn.execute("SELECT currency FROM businesses WHERE id = %s", (listing_id,)).fetchone()["currency"]

        def row(key: str, label: str, fmt, higher_better: bool | None, slack: float) -> None:
            vals = [p[key] for p in peers if p[key] is not None]
            if mine[key] is None or len(vals) < 2:
                return
            avg = sum(vals) / len(vals)
            allv = vals + [mine[key]]
            diff = mine[key] - avg
            if higher_better is None:  # price: cheaper is good value, otherwise just "same"
                verdict = "value" if diff < -slack * avg else "same"
            elif abs(diff) <= slack * (avg or 1):
                verdict = "same"
            else:
                verdict = "better" if (diff > 0) == higher_better else "behind"
            compare.append({"key": key, "label": label, "you": fmt(mine[key]), "area": fmt(avg), "you_pos": _scale(allv, mine[key]),
                            "area_pos": _scale(allv, avg), "verdict": verdict})

        row("price", "Price a night", lambda c: f"{cur} {c / 100:,.0f}", None, 0.05)
        row("rating", "Rating", lambda r: f"★ {r:.1f}", True, 0.02)
        row("answer", "Answer time", lambda h: f"{h:.0f} h" if h >= 1 else "under 1 h", False, 0.15)
        row("photos", "Photos", lambda n: f"{n:.0f}", True, 0.1)
        row("booked", "Nights booked (30 days)", lambda p: f"{p:.0f}%", True, 0.05)

    tips = []
    if (mine["photos"] or 0) < 20:
        tips.append({"key": "photos", "title": f"Add {20 - (mine['photos'] or 0)} more photos", "why": "Places with 20 or more photos get more page visits."})
    empty_soon = conn.execute(
        f"""SELECT count(*)::int AS n FROM generate_series(current_date, current_date + 13, interval '1 day') d, rooms r
            WHERE r.business_id = %s AND r.is_active AND rooms_free(r.id, d::date, d::date + 1) > 0""",
        (listing_id,),
    ).fetchone()["n"]
    last_minute_on = conn.execute(
        "SELECT 1 FROM business_deals WHERE business_id = %s AND kind = 'last_minute' AND is_on", (listing_id,)
    ).fetchone()
    if empty_soon >= 3 and not last_minute_on:
        tips.append({"key": "deal", "title": "Turn on a last-minute deal", "why": f"{empty_soon} room-nights in the next two weeks are still empty."})
    want = conn.execute(
        """SELECT n, count(DISTINCT t.user_id)::int AS c FROM trips t JOIN users u ON u.id = t.user_id, unnest(u.needs) n
           WHERE t.destination_id = %s AND t.created_at > now() - interval '90 days' AND NOT (n = ANY(%s))
           GROUP BY n ORDER BY c DESC LIMIT 1""",
        (me["destination_id"], me["needs_supported"]),
    ).fetchone() if me["destination_id"] else None
    if want and want["c"] >= 3:
        tips.append({"key": f"need:{want['n']}", "title": f"Say if you offer: {want['n']}", "why": f"{want['c']} travellers planning trips here need it."})

    return {
        "listing_id": listing_id, "period": period, "label": start.strftime("%B"),
        "funnel": {"seen": max(v["seen"], v["opened"]), "opened": v["opened"], "saved": saved, "booked": booked},
        "change_pct": change, "days": days, "sources": sources,
        "peers": len(peers), "area": area["name"] if area else "", "compare": compare, "tips": tips,
    }


# ---------- money ----------
@router.get("/money", response_model=MoneyOut)
def money(user: BusinessUser, conn: Conn) -> dict:
    owner = user["id"]
    rows = conn.execute(EARN_SQL.replace("SELECT bk.check_in", f"SELECT {HELD_BACK} AS held_back, bk.check_in"), (owner,)).fetchall()
    today = date.today()
    currency = max({r["currency"] for r in rows} or {"USD"}, key=lambda c: sum(1 for r in rows if r["currency"] == c))
    rows = [r for r in rows if r["currency"] == currency]
    out_rows, pots = [], {"held": [0, 0], "ready": [0, 0], "paid": [0, 0]}
    next_payout = None
    for r in rows:
        what = f"{r['room_name']} · {r['check_in'].day} {r['check_in']:%b} – {r['check_out'].day} {r['check_out']:%b}"
        base = {"ref": r["ref"], "guest_name": r["guest_name"], "what": what, "paid_cents": r["total_cents"] - r["refund_cents"],
                "fee_cents": r["fee_cents"], "you_cents": r["payout_cents"]}
        payday = _friday_after(r["check_in"])
        if r["held_back"] and r["status"] in ("held", "checked_in", "completed"):
            out_rows.append(base | {"state": "hold", "note": "A dispute or complaint about this booking is open. The money stays with Romoa until it is sorted."})
            pots["held"][0] += r["payout_cents"]
            pots["held"][1] += 1
        elif r["status"] == "held" and r["check_in"] >= today - timedelta(days=1):
            out_rows.append(base | {"state": "held", "release_on": r["check_in"], "note": "Released when the guest checks in."})
            pots["held"][0] += r["payout_cents"]
            pots["held"][1] += 1
        elif _earned(r) and r["payout_cents"] > 0 and payday > today:
            out_rows.append(base | {"state": "ready", "release_on": payday, "note": "In your next payout."})
            pots["ready"][0] += r["payout_cents"]
            pots["ready"][1] += 1
            next_payout = min(next_payout or payday, payday)
        elif _earned(r) and r["payout_cents"] > 0 and payday > today - timedelta(days=60):
            out_rows.append(base | {"state": "paid", "release_on": payday, "note": "Sent on payday."})
            if (payday.year, payday.month) == (today.year, today.month):
                pots["paid"][0] += r["payout_cents"]
                pots["paid"][1] += 1
    order = {"hold": 0, "held": 1, "ready": 2, "paid": 3}
    out_rows.sort(key=lambda x: (order[x["state"]], x.get("release_on") or today))
    in_month = [r for r in rows if (r["check_in"].year, r["check_in"].month) == (today.year, today.month)]
    fee_bps = conn.execute("SELECT (value #>> '{}')::int AS v FROM settings WHERE key = 'platform_fee_bps'").fetchone()
    payout = conn.execute("SELECT payout FROM users WHERE id = %s", (owner,)).fetchone()["payout"]
    return {
        "currency": currency,
        "month_label": today.strftime("%B"),
        "month_earn_cents": sum(r["total_cents"] - r["refund_cents"] - r["fee_cents"] for r in in_month),
        "month_bookings": sum(1 for r in in_month if r["status"] != "refunded"),
        "fee_percent": (fee_bps["v"] if fee_bps else 1000) / 100,
        "pots": [{"key": k, "cents": v[0], "count": v[1]} for k, v in pots.items()],
        "rows": out_rows[:60],
        "next_payout": next_payout,
        "payout": _mask(payout),
    }
