"""Local tips, fair-price reports and in-app notifications."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from urllib.parse import quote

from fastapi import APIRouter, status
from psycopg.types.json import Jsonb

from ..local_tips import utc_offset
from ..deps import Conn, VerifiedUser, api_error
from ..schemas import LocalInfoOut, NotificationOut, NotifyPrefs, PriceReportIn, PriceReportOut, ReadIn

router = APIRouter(tags=["tools"])


# ---------- local tips ----------
@router.get("/destinations/{slug}/local", response_model=LocalInfoOut)
def local_info(slug: str, conn: Conn) -> dict:
    """Fair prices, essentials, customs and opening hours, for saving on the phone."""
    d = conn.execute("SELECT id, slug, name, country, lat, lng, local_info FROM destinations WHERE slug = %s AND status <> 'draft'", (slug,)).fetchone()
    if d is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    info = d["local_info"] or {}
    reports = conn.execute(
        """SELECT item, amount::float8 AS amount, currency, note, created_at FROM price_reports
           WHERE destination_id = %s ORDER BY created_at DESC LIMIT 10""",
        (d["id"],),
    ).fetchall()
    return {
        "slug": d["slug"],
        "name": d["name"],
        "lat": d["lat"],
        "lng": d["lng"],
        "currency": info.get("currency", "USD"),
        "usd_rate": info.get("usd_rate", 1.0),
        "utc_offset": utc_offset(info.get("tz"), float(info.get("utc_offset") or 0), info.get("dst")),
        "country": d["country"] or "",
        "prices": info.get("prices", []),
        "essentials": info.get("essentials", []),
        "customs": info.get("customs", []),
        "hours": info.get("hours", []),
        "recent_reports": reports,
    }


@router.post("/destinations/{slug}/prices", response_model=PriceReportOut, status_code=status.HTTP_201_CREATED)
def report_price(slug: str, body: PriceReportIn, conn: Conn, user: VerifiedUser) -> dict:
    """Tell other travellers what you paid."""
    d = conn.execute("SELECT id FROM destinations WHERE slug = %s AND status <> 'draft'", (slug,)).fetchone()
    if d is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    recent = conn.execute(
        "SELECT count(*) AS n FROM price_reports WHERE user_id = %s AND created_at > now() - interval '1 day'", (user["id"],)
    ).fetchone()["n"]
    if recent >= 20:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_reports", "Thanks! That's plenty for today.")
    return conn.execute(
        """INSERT INTO price_reports (destination_id, user_id, item, amount, currency, note) VALUES (%s, %s, %s, %s, %s, %s)
           RETURNING item, amount::float8 AS amount, currency, note, created_at""",
        (d["id"], user["id"], body.item, body.amount, body.currency, body.note),
    ).fetchone()


# ---------- notifications ----------
_MILESTONES = (30, 14, 7, 3, 1, 0)
_PREF_OF = {"pay": "pay", "trip": "trip", "memory": "trip", "rate": "trip", "social": "social", "news": "social"}
# Travel alerts and answers from Romoa always show.
_ALERT_ICON = {"safety": "⚠️", "weather": "🌧", "info": "ℹ️"}
_ALERT_TITLE = {"safety": "Safety alert", "weather": "Weather", "info": "Good to know"}


def _money(cents: int, currency: str) -> str:
    amount = cents / 100
    return f"{currency} {amount:,.0f}" if amount == int(amount) else f"{currency} {amount:,.2f}"


def build_notifications(conn: Conn, user: dict, now: datetime | None = None) -> list[dict]:
    """Work out what's worth telling you right now, newest first."""
    now = now or datetime.now().astimezone()
    today = now.date()
    uid = user["id"]
    out: list[dict] = []

    # Payments to make before a room is released.
    for b in conn.execute(
        """SELECT bk.id, bk.total_cents, bk.currency, bk.expires_at, bk.created_at, b.name FROM bookings bk
           JOIN businesses b ON b.id = bk.business_id
           WHERE bk.traveller_id = %s AND bk.status = 'pending_payment' AND bk.expires_at > now()""",
        (uid,),
    ):
        out.append(
            {
                "key": f"pay:{b['id']}",
                "kind": "pay",
                "icon": "⏰",
                "title": "Pay to keep your room",
                "body": (
                    f"{b['name']} is held until {b['expires_at'].astimezone(now.tzinfo):%H:%M}. "
                    f"Pay {_money(b['total_cents'], b['currency'])} to confirm."
                ),
                "action": "Pay now",
                "link": f"/booking/{b['id']}",
                "at": b["created_at"],
            }
        )

    # Bookings confirmed in the last two weeks.
    for b in conn.execute(
        """SELECT bk.id, bk.ref, bk.check_in, bk.check_out, b.name,
                  (SELECT max(e.at) FROM booking_events e WHERE e.booking_id = bk.id AND e.to_status = 'held') AS at
           FROM bookings bk JOIN businesses b ON b.id = bk.business_id
           WHERE bk.traveller_id = %s AND bk.status IN ('held', 'checked_in')""",
        (uid,),
    ):
        if b["at"] and b["at"] > now - timedelta(days=14):
            out.append(
                {
                    "key": f"confirmed:{b['id']}",
                    "kind": "pay",
                    "icon": "🎉",
                    "title": "Booking confirmed",
                    "body": f"{b['name']} · {b['check_in']:%d %b} to {b['check_out']:%d %b} · ref {b['ref']}.",
                    "action": "View booking",
                    "link": f"/booking/{b['id']}",
                    "at": b["at"],
                }
            )

    trips = conn.execute(
        """SELECT t.id, t.start_date, t.end_date, t.day_count, t.checks, t.created_at, d.name, d.slug,
                  EXISTS (SELECT 1 FROM destination_ratings r WHERE r.destination_id = d.id AND r.user_id = %s) AS rated
           FROM trips t JOIN destinations d ON d.id = t.destination_id WHERE t.user_id = %s""",
        (uid, uid),
    ).fetchall()
    for t in trips:
        start: date | None = t["start_date"]
        # Countdown, once you pass 30, 14, 7, 3 and 1 days to go, and on the day.
        if start and start >= today:
            left = (start - today).days
            stone = min((m for m in _MILESTONES if left <= m), default=None)
            if stone is not None:
                todo = [c for c in ("guide", "contact", "invite", "pack", "offline", "taxi") if c not in t["checks"]]
                when = "Today's the day" if left == 0 else f"{left} {'day' if left == 1 else 'days'} to go"
                out.append(
                    {
                        "key": f"countdown:{t['id']}:{stone}",
                        "kind": "trip",
                        "icon": "✅",
                        "title": f"{when} · {t['name']}",
                        "body": f"{len(todo)} things left on your checklist." if todo else "Your checklist is done. Have a great trip!",
                        "action": "See the checklist",
                        "link": "/profile",
                        "at": datetime.combine(start - timedelta(days=stone), datetime.min.time(), now.tzinfo),
                    }
                )
        # Days you finished but haven't saved as a memory (the 3 most recent).
        if start:
            rows = conn.execute(
                """SELECT p.day, count(*) AS n, count(p.done_at) AS done FROM plan_items p
                   WHERE p.trip_id = %s AND NOT EXISTS (SELECT 1 FROM memories m WHERE m.trip_id = p.trip_id AND m.day = p.day)
                   GROUP BY p.day ORDER BY p.day DESC""",
                (t["id"],),
            ).fetchall()
            shown = 0
            for r in rows:
                day_date = start + timedelta(days=r["day"])
                if day_date > today or (r["done"] < r["n"] and day_date >= today):
                    continue
                out.append(
                    {
                        "key": f"memory:{t['id']}:{r['day']}",
                        "kind": "memory",
                        "icon": "📸",
                        "title": f"Save Day {r['day'] + 1} in {t['name']} as a memory",
                        "body": "Add photos and a few words while you still remember the details.",
                        "action": "Add memories",
                        "link": f"/memory/{t['id']}/{r['day']}",
                        "at": datetime.combine(day_date, datetime.min.time(), now.tzinfo) + timedelta(hours=20),
                    }
                )
                shown += 1
                if shown == 3:
                    break
        # Ask for a rating after the trip.
        if t["end_date"] and t["end_date"] < today and not t["rated"] and t["end_date"] > today - timedelta(days=60):
            out.append(
                {
                    "key": f"rate:{t['id']}",
                    "kind": "rate",
                    "icon": "⭐",
                    "title": f"How was {t['name']}?",
                    "body": "Your rating helps rank the best places for the next traveller.",
                    "action": "Rate it",
                    "link": f"/destination/{t['slug']}",
                    "at": datetime.combine(t["end_date"] + timedelta(days=1), datetime.min.time(), now.tzinfo),
                }
            )

    # Your tips that helped other travellers.
    for c in conn.execute(
        """SELECT c.id, c.body, d.name, d.slug, count(h.user_id)::int AS n FROM destination_comments c
           JOIN destinations d ON d.id = c.destination_id
           JOIN comment_helpful h ON h.comment_id = c.id AND h.user_id <> c.user_id
           WHERE c.user_id = %s GROUP BY c.id, d.name, d.slug""",
        (uid,),
    ):
        snippet = c["body"] if len(c["body"]) <= 70 else c["body"][:67].rstrip() + "…"
        out.append(
            {
                "key": f"helpful:{c['id']}:{c['n']}",
                "kind": "social",
                "icon": "👍",
                "title": f"Your tip helped {c['n']} {'traveller' if c['n'] == 1 else 'travellers'}",
                "body": f"“{snippet}”",
                "action": f"See {c['name']}",
                "link": f"/destination/{c['slug']}",
                "at": now - timedelta(hours=1),
            }
        )

    out += _admin_news(conn, uid, now)
    out += _place_news(conn, uid)
    out += _message_news(conn, uid)
    out += _business_news(conn, user, now)
    out += _romoa_news(conn, user)

    prefs = {**NotifyPrefs().model_dump(), **(user.get("notify_prefs") or {})}
    out = [n for n in out if prefs.get(_PREF_OF.get(n["kind"], ""), True)]
    read = {
        r["key"]
        for r in conn.execute("SELECT key FROM notification_reads WHERE user_id = %s AND key = ANY(%s)", (uid, [n["key"] for n in out]))
    }
    for n in out:
        n["unread"] = n["key"] not in read
    return sorted(out, key=lambda n: n["at"], reverse=True)


_UPDATE_ICON = {"news": "📰", "event": "🎉", "offer": "🏷️", "closed": "🔧", "full": "🔴"}


def _snippet(text: str, n: int = 90) -> str:
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


def _message_news(conn: Conn, uid) -> list[dict]:
    """A place answered you and you haven't read it yet: one line per chat, newest message."""
    out = []
    for m in conn.execute(
        """SELECT DISTINCT ON (c.id) c.id AS conv, m.id, m.body, m.created_at, b.name,
                  (SELECT count(*) FROM messages x WHERE x.conversation_id = c.id AND NOT x.from_guest AND x.read_at IS NULL)::int AS n
           FROM conversations c JOIN messages m ON m.conversation_id = c.id JOIN businesses b ON b.id = c.business_id
           WHERE c.traveller_id = %s AND NOT m.from_guest AND m.read_at IS NULL AND m.created_at > now() - interval '30 days'
           ORDER BY c.id, m.id DESC""",
        (uid,),
    ):
        out.append({"key": f"msg:{m['conv']}:{m['id']}", "kind": "message", "icon": "💬",
                    "title": f"{m['name']} replied" + (f" ({m['n']} new)" if m["n"] > 1 else ""),
                    "body": _snippet(m["body"]), "action": "Open the chat",
                    "link": f"/chat/{m['conv']}?title={quote(m['name'])}", "at": m["created_at"]})
    return out


def _business_news(conn: Conn, user: dict, now: datetime) -> list[dict]:
    """For the people running a business: where each listing stands, new bookings and unread guest messages."""
    if user.get("role") == "business":
        owner, is_owner = user["id"], True
    else:
        row = conn.execute("SELECT owner_id FROM business_staff WHERE staff_id = %s", (user["id"],)).fetchone()
        if row is None:
            return []
        owner, is_owner = row["owner_id"], False
    out: list[dict] = []

    if is_owner:
        for b in conn.execute(
            """SELECT id, name, status::text AS status, submitted_at, verified_at, review_note,
                      COALESCE(submitted_at, created_at) AS updated_at
               FROM businesses WHERE owner_id = %s""",
            (owner,),
        ):
            stamp = lambda t: int(t.timestamp()) if t else 0  # noqa: E731
            if b["status"] == "pending_review":
                out.append({"key": f"review:{b['id']}:{stamp(b['submitted_at'])}", "kind": "business", "icon": "🔎",
                            "title": f"We're checking {b['name']}",
                            "body": "A person from Romoa checks every listing, usually within 2 working days. We'll tell you here and by email.",
                            "action": "See the listing", "link": "/business/listings", "at": b["submitted_at"] or now})
            elif b["status"] == "verified" and b["verified_at"] and b["verified_at"] > now - timedelta(days=30):
                out.append({"key": f"live:{b['id']}:{stamp(b['verified_at'])}", "kind": "business", "icon": "🎉",
                            "title": f"{b['name']} is live on Romoa",
                            "body": "Travellers can find it and book now. Add deals and updates to stand out.",
                            "action": "Open the dashboard", "link": "/business", "at": b["verified_at"]})
            elif b["status"] == "draft" and b["review_note"]:
                out.append({"key": f"fix:{b['id']}:{abs(hash(b['review_note'])) % 10**9}", "kind": "business", "icon": "✏️",
                            "title": f"One thing to fix on {b['name']}", "body": _snippet(b["review_note"], 140),
                            "action": "Fix it", "link": "/business/listings", "at": b["updated_at"] or now})
            elif b["status"] == "suspended":
                out.append({"key": f"paused:{b['id']}", "kind": "business", "icon": "⏸️",
                            "title": f"{b['name']} is paused",
                            "body": "Travellers can't book it right now. Ask Romoa in Help & complaints to find out why.",
                            "action": "Get help", "link": "/help", "at": b["updated_at"] or now})

    for bk in conn.execute(
        """SELECT bk.id, bk.check_in, bk.check_out, u.full_name, r.name AS room, b.name,
                  (SELECT max(e.at) FROM booking_events e WHERE e.booking_id = bk.id AND e.to_status = 'held') AS at
           FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN users u ON u.id = bk.traveller_id
           JOIN rooms r ON r.id = bk.room_id
           WHERE b.owner_id = %s AND bk.status IN ('held', 'checked_in')""",
        (owner,),
    ):
        if bk["at"] and bk["at"] > now - timedelta(days=14):
            out.append({"key": f"newbk:{bk['id']}", "kind": "booking", "icon": "🛎️",
                        "title": f"New booking · {bk['full_name']}",
                        "body": f"{bk['room']} at {bk['name']} · {bk['check_in']:%d %b} to {bk['check_out']:%d %b}. Paid, and held by Romoa until check-in.",
                        "action": "See bookings", "link": "/business/bookings", "at": bk["at"]})

    for m in conn.execute(
        """SELECT DISTINCT ON (c.id) c.id AS conv, m.id, m.body, m.created_at, u.full_name, b.name,
                  (SELECT count(*) FROM messages x WHERE x.conversation_id = c.id AND x.from_guest AND x.read_at IS NULL)::int AS n
           FROM conversations c JOIN messages m ON m.conversation_id = c.id
           JOIN businesses b ON b.id = c.business_id JOIN users u ON u.id = c.traveller_id
           WHERE b.owner_id = %s AND m.from_guest AND m.read_at IS NULL AND m.created_at > now() - interval '30 days'
           ORDER BY c.id, m.id DESC""",
        (owner,),
    ):
        out.append({"key": f"guestmsg:{m['conv']}:{m['id']}", "kind": "message", "icon": "💬",
                    "title": f"{m['full_name']} sent a message" + (f" ({m['n']} new)" if m["n"] > 1 else ""),
                    "body": _snippet(m["body"]), "action": "Reply",
                    "link": f"/chat/{m['conv']}?as=business&title={quote(m['full_name'])}&sub={quote(m['name'])}",
                    "at": m["created_at"]})
    return out


def _romoa_news(conn: Conn, user: dict) -> list[dict]:
    """Messages from Romoa you haven't opened yet. Opening one in the inbox clears it here too."""
    from .romoa_messages import for_user

    return [
        {"key": f"romoa:{m['id']}", "kind": "romoa", "icon": "📣", "title": f"From Romoa: {m['title']}", "body": _snippet(m["body"]),
         "action": "Read", "link": f"/romoa/{m['id']}", "at": m["sent_at"]}
        for m in for_user(conn, user, unread_only=True)[:5]
    ]


def _place_news(conn: Conn, uid) -> list[dict]:
    """Updates from places you saved, when the place chose to send them."""
    out = []
    for u in conn.execute(
        """SELECT u.id, u.kind, u.body, u.created_at, b.id AS business_id, b.name, romoa_is_stay(b.kind) AS stay
           FROM business_updates u JOIN saved_businesses s ON s.business_id = u.business_id JOIN businesses b ON b.id = u.business_id
           WHERE s.user_id = %s AND u.notify AND u.ended_at IS NULL AND u.show_until >= current_date
             AND u.created_at > now() - interval '14 days' AND b.status = 'verified'
           ORDER BY u.created_at DESC LIMIT 5""",
        (uid,),
    ):
        out.append({"key": f"place:{u['id']}", "kind": "news", "icon": _UPDATE_ICON[u["kind"]], "title": f"News from {u['name']}",
                    "body": u["body"], "action": f"See {u['name']}",
                    "link": f"/{'stay' if u['stay'] else 'service'}/{u['business_id']}", "at": u["created_at"]})
    return out


def _admin_news(conn: Conn, uid, now: datetime) -> list[dict]:
    """What Romoa's team sent you: travel alerts, new and newly opened destinations, help answers, dispute decisions."""
    out: list[dict] = []
    for a in conn.execute(
        """SELECT a.id, a.kind, a.body, a.created_at, d.name, d.slug FROM travel_alert_people ap
           JOIN travel_alerts a ON a.id = ap.alert_id JOIN destinations d ON d.id = a.destination_id
           WHERE ap.user_id = %s AND a.created_at > now() - interval '3 days'""",
        (uid,),
    ):
        out.append({"key": f"alert:{a['id']}", "kind": "alert", "icon": _ALERT_ICON[a["kind"]],
                    "title": f"{_ALERT_TITLE[a['kind']]} · {a['name']}", "body": a["body"], "action": f"See {a['name']}",
                    "link": f"/destination/{a['slug']}", "at": a["created_at"]})
    for d in conn.execute(
        """SELECT d.id, d.name, d.slug, d.live_at FROM destination_follows f JOIN destinations d ON d.id = f.destination_id
           WHERE f.user_id = %s AND d.status = 'live' AND d.live_at > now() - interval '30 days'""",
        (uid,),
    ):
        out.append({"key": f"open:{d['id']}", "kind": "news", "icon": "🎉", "title": f"{d['name']} is open",
                    "body": "You asked us to tell you. You can plan your trip and book places there now.",
                    "action": f"See {d['name']}", "link": f"/destination/{d['slug']}", "at": d["live_at"]})
    for d in conn.execute(
        """SELECT d.id, d.name, d.slug, d.status, d.tagline, d.opens_on, d.announced_at FROM destinations d, users u
           WHERE u.id = %(u)s AND d.status <> 'draft' AND d.announced_at > now() - interval '14 days'
             AND u.created_at < d.announced_at AND u.role = 'traveller'
             AND (d.interests && u.interests OR cardinality(u.interests) = 0)
             AND NOT EXISTS (SELECT 1 FROM destination_follows f WHERE f.destination_id = d.id AND f.user_id = u.id)""",
        {"u": uid},
    ):
        soon = d["status"] == "soon"
        when = f" · opens {d['opens_on'].day} {d['opens_on']:%b}" if soon and d["opens_on"] else ""
        out.append({"key": f"news:{d['id']}:{d['announced_at']:%Y%m%d}", "kind": "news", "icon": "✨",
                    "title": f"New on Romoa: {d['name']}" if soon else f"{d['name']} is now on Romoa",
                    "body": (d["tagline"] or "A new place to explore.") + when,
                    "action": "Tell me when it opens" if soon else f"See {d['name']}", "link": f"/destination/{d['slug']}",
                    "at": d["announced_at"]})
    for t in conn.execute(
        """SELECT t.id, t.subject, m.id AS msg, m.created_at FROM help_tickets t
           JOIN LATERAL (SELECT id, from_staff, created_at FROM help_messages WHERE ticket_id = t.id ORDER BY id DESC LIMIT 1) m ON true
           WHERE t.user_id = %s AND m.from_staff AND m.created_at > now() - interval '14 days'""",
        (uid,),
    ):
        out.append({"key": f"help:{t['id']}:{t['msg']}", "kind": "help", "icon": "💬", "title": "Romoa answered your question",
                    "body": t["subject"], "action": "Read the answer", "link": f"/help/{t['id']}", "at": t["created_at"]})
    for x in conn.execute(
        """SELECT dp.id, dp.booking_id, dp.refund_cents, dp.decided_at, bk.currency, b.name FROM disputes dp
           JOIN bookings bk ON bk.id = dp.booking_id JOIN businesses b ON b.id = bk.business_id
           WHERE bk.traveller_id = %s AND dp.status = 'decided' AND dp.decided_at > now() - interval '30 days'""",
        (uid,),
    ):
        got = f"{_money(x['refund_cents'], x['currency'])} is on its way back to you." if x["refund_cents"] else "There is no refund this time."
        out.append({"key": f"dispute:{x['id']}", "kind": "pay", "icon": "⚖️", "title": f"We decided on your problem at {x['name']}",
                    "body": got, "action": "See why", "link": f"/booking/{x['booking_id']}", "at": x["decided_at"]})
    return out


@router.get("/me/notifications", response_model=list[NotificationOut])
def my_notifications(conn: Conn, user: VerifiedUser) -> list[dict]:
    return build_notifications(conn, _with_prefs(conn, user))


@router.post("/me/notifications/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_read(body: ReadIn, conn: Conn, user: VerifiedUser) -> None:
    """Mark notifications read; send no keys to mark everything read."""
    keys = body.keys or [n["key"] for n in build_notifications(conn, _with_prefs(conn, user))]
    for key in dict.fromkeys(keys):
        conn.execute("INSERT INTO notification_reads (user_id, key) VALUES (%s, %s) ON CONFLICT DO NOTHING", (user["id"], key))


def _with_prefs(conn: Conn, user: dict) -> dict:
    prefs = conn.execute("SELECT notify_prefs FROM users WHERE id = %s", (user["id"],)).fetchone()["notify_prefs"]
    return {**user, "notify_prefs": prefs}


@router.get("/me/notification-settings", response_model=NotifyPrefs)
def get_prefs(conn: Conn, user: VerifiedUser) -> dict:
    return {**NotifyPrefs().model_dump(), **_with_prefs(conn, user)["notify_prefs"]}


@router.put("/me/notification-settings", response_model=NotifyPrefs)
def set_prefs(body: NotifyPrefs, conn: Conn, user: VerifiedUser) -> dict:
    conn.execute("UPDATE users SET notify_prefs = %s WHERE id = %s", (Jsonb(body.model_dump()), user["id"]))
    return body.model_dump()
