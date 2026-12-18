"""Romoa admin: overview, checking businesses, reports, bookings and refunds, payouts, fee, admins, activity.

Every route needs an admin who signed in with their password and the emailed code (see deps.admin_user).
Every change an admin makes is written to admin_log.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status
from psycopg import Connection

from ..config import get_settings
from ..deps import AdminUser, Conn, OwnerAdmin, api_error
from ..mailer import send_notice
from ..schemas import (
    AdminActivity,
    AdminBizDetail,
    AdminBizList,
    AdminBizTab,
    AdminBookingDetail,
    AdminBookingRow,
    AdminListingOut,
    AdminNoteIn,
    AdminOverview,
    AdminPayoutIn,
    AdminPayouts,
    AdminPerson,
    AdminRange,
    AdminRefundIn,
    AdminReportList,
    AdminReportOut,
    AdminResolveIn,
    AdminVerifyIn,
    BookingDetail,
    ExpiredOut,
    FeeIn,
    FeeOut,
    ListingOut,
    ListingStatus,
    RefundIn,
    VerifyIn,
)
from .bookings import booking_detail
from .biz_tools import HELD_BACK
from .business import LISTING_COLS, LISTING_FROM, _listing, _mask

router = APIRouter(prefix="/admin", tags=["admin"])

PAID = "EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = bk.id)"
EARNED = "(bk.status IN ('checked_in', 'completed') OR (bk.status = 'cancelled' AND bk.payout_cents > 0))"
# The Friday after check-in, same rule as the business earnings screen.
_DOW = "mod(12 - extract(isodow FROM bk.check_in)::int, 7)"
PAYDAY = f"(bk.check_in + (CASE WHEN {_DOW} = 0 THEN 7 ELSE {_DOW} END))"


def _log(conn: Connection, admin: dict, text: str) -> None:
    conn.execute("INSERT INTO admin_log (admin_id, action) VALUES (%s, %s)", (admin["id"], text[:300]))


def _money(cents: int, currency: str = "USD") -> str:
    """$1,234 for dollars, otherwise "KES 15,000": amounts in messages are in the booking's own money."""
    amount = f"{cents / 100:,.0f}" if cents % 100 == 0 else f"{cents / 100:,.2f}"
    return f"${amount}" if currency == "USD" else f"{currency} {amount}"


def _payday(today: date) -> date:
    """This week's payout day: today if it is Friday, otherwise the coming Friday."""
    return today + timedelta(days=(4 - today.weekday()) % 7)


def _fee_bps(conn: Connection) -> int:
    row = conn.execute("SELECT (value #>> '{}')::int AS bps FROM settings WHERE key = 'platform_fee_bps'").fetchone()
    return row["bps"] if row else 1000


# ---------- overview ----------
_RANGE_SQL = {
    "today": ("date_trunc('day', now())", "interval '1 day'"),
    "week": ("now() - interval '7 days'", "interval '7 days'"),
    "month": ("now() - interval '28 days'", "interval '28 days'"),
}
_BARS_SQL = {
    "today": """SELECT to_char(s, 'HH24') || 'h' AS label,
                  (SELECT count(*) FROM bookings bk
                   WHERE {paid} AND bk.created_at >= s AND bk.created_at < s + interval '4 hours')::int AS n
                FROM generate_series(date_trunc('day', now()), date_trunc('day', now()) + interval '20 hours',
                                     interval '4 hours') s ORDER BY s""",
    "week": """SELECT to_char(s, 'Dy') AS label,
                  (SELECT count(*) FROM bookings bk WHERE {paid} AND bk.created_at::date = s::date)::int AS n
                FROM generate_series(current_date - 6, current_date, interval '1 day') s ORDER BY s""",
    "month": """SELECT to_char(s, 'DD Mon') AS label,
                  (SELECT count(*) FROM bookings bk
                   WHERE {paid} AND bk.created_at::date >= s::date AND bk.created_at::date < s::date + 7)::int AS n
                FROM generate_series(current_date - 27, current_date - 6, interval '7 days') s ORDER BY s""",
}


@router.get("/overview", response_model=AdminOverview)
def overview(admin: AdminUser, conn: Conn, range: Annotated[AdminRange, Query()] = "week") -> dict:  # noqa: A002
    start, span = _RANGE_SQL[range]
    stats = conn.execute(
        f"""SELECT
              (SELECT count(*) FROM bookings bk WHERE {PAID} AND bk.created_at >= {start})::int AS bookings,
              (SELECT count(*) FROM bookings bk
               WHERE {PAID} AND bk.created_at >= {start} - {span} AND bk.created_at < {start})::int AS bookings_prev,
              (SELECT COALESCE(sum(romoa_usd_cents(bk.total_cents, bk.currency)), 0) FROM bookings bk
               WHERE {PAID} AND bk.created_at >= {start})::bigint AS paid_cents,
              (SELECT COALESCE(sum(romoa_usd_cents(bk.fee_cents, bk.currency)), 0) FROM bookings bk
               WHERE {PAID} AND bk.created_at >= {start})::bigint AS fee_cents,
              (SELECT count(*) FROM users WHERE role = 'traveller' AND created_at >= {start})::int AS travellers,
              (SELECT count(*) FROM users WHERE role = 'business' AND created_at >= {start})::int AS businesses"""
    ).fetchone()
    todo = conn.execute(
        """SELECT (SELECT count(*) FROM businesses WHERE status = 'pending_review')::int AS waiting,
                  (SELECT floor(extract(epoch FROM now() - min(submitted_at)) / 3600)::int FROM businesses
                   WHERE status = 'pending_review') AS oldest_wait_hours,
                  (SELECT count(*) FROM guest_reports WHERE outcome IS NULL)::int AS reports,
                  (SELECT reason FROM guest_reports WHERE outcome IS NULL ORDER BY created_at DESC LIMIT 1) AS report_note"""
    ).fetchone()
    pay = _payout_rows(conn)
    due = [p for p in pay["items"] if not p["sent"]]
    todo.update(payouts_cents=sum(p["cents"] for p in due), payouts_count=len(due), payday=pay["payday"])
    places = conn.execute(
        f"""SELECT d.city AS name, count(*)::int AS n FROM bookings bk JOIN businesses b ON b.id = bk.business_id
            JOIN destinations d ON d.id = b.destination_id
            WHERE {PAID} AND bk.created_at >= {start} GROUP BY d.city ORDER BY n DESC, d.city LIMIT 4"""
    ).fetchall()
    return {
        "todo": todo,
        "stats": stats,
        "bars": conn.execute(_BARS_SQL[range].format(paid=PAID)).fetchall(),
        "places": places,
        "activity": _activity(conn, admin, 6),
        "fee_percent": _fee_bps(conn) / 100,
    }


def _activity(conn: Connection, admin: dict, limit: int) -> list[dict]:
    return conn.execute(
        """SELECT COALESCE(u.full_name, 'Server') AS who, (l.admin_id = %s) IS TRUE AS mine, l.action AS text, l.at
           FROM admin_log l LEFT JOIN users u ON u.id = l.admin_id ORDER BY l.at DESC, l.id DESC LIMIT %s""",
        (admin["id"], limit),
    ).fetchall()


@router.get("/activity", response_model=list[AdminActivity])
def activity(admin: AdminUser, conn: Conn, limit: Annotated[int, Query(ge=1, le=200)] = 50) -> list[dict]:
    return _activity(conn, admin, limit)


# ---------- businesses ----------
_TAB_STATUS = {"waiting": "pending_review", "live": "verified", "suspended": "suspended"}
BIZ_COLS = """b.id, b.name, b.kind, d.city, u.full_name AS owner_name, u.email AS owner_email, b.status,
  b.submitted_at, b.verified_at,
  CASE WHEN b.status = 'pending_review' THEN floor(extract(epoch FROM now() - b.submitted_at) / 3600)::int END AS waiting_hours,
  (SELECT count(*) FROM business_photos p WHERE p.business_id = b.id)::int AS photo_count,
  (SELECT count(*) FROM guest_reports r JOIN conversations c ON c.id = r.conversation_id
     WHERE c.business_id = b.id AND r.by_guest)::int AS reports,
  (SELECT count(*) FROM bookings bk WHERE bk.business_id = b.id AND bk.status IN ('held', 'checked_in', 'completed'))::int AS bookings"""
BIZ_FROM = "FROM businesses b JOIN users u ON u.id = b.owner_id LEFT JOIN destinations d ON d.id = b.destination_id"


@router.get("/businesses", response_model=AdminBizList)
def businesses(_: AdminUser, conn: Conn, tab: Annotated[AdminBizTab, Query()] = "waiting") -> dict:
    counts = conn.execute(
        """SELECT count(*) FILTER (WHERE status = 'pending_review')::int AS waiting,
                  count(*) FILTER (WHERE status = 'verified')::int AS live,
                  count(*) FILTER (WHERE status = 'suspended')::int AS suspended FROM businesses"""
    ).fetchone()
    order = "b.submitted_at NULLS LAST, b.created_at" if tab == "waiting" else "b.name"
    items = conn.execute(f"SELECT {BIZ_COLS} {BIZ_FROM} WHERE b.status = %s ORDER BY {order} LIMIT 300", (_TAB_STATUS[tab],)).fetchall()
    return {"counts": counts, "items": items}


def _biz(conn: Connection, business_id: UUID) -> dict:
    row = conn.execute(
        f"""SELECT {BIZ_COLS}, b.about, b.address, b.phone, b.needs_supported, b.needs_verified, b.review_note, b.owner_id,
                   u.payout <> '{{}}'::jsonb AS payout_set
            {BIZ_FROM} WHERE b.id = %s""",
        (business_id,),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", "Business not found.")
    row["photos"] = [
        r["url"]
        for r in conn.execute("SELECT url FROM business_photos WHERE business_id = %s ORDER BY position, id", (business_id,)).fetchall()
    ]
    row["docs"] = conn.execute(
        "SELECT kind, '/media/' || path AS url, created_at AS uploaded_at FROM business_documents WHERE owner_id = %s ORDER BY kind",
        (row["owner_id"],),
    ).fetchall()
    return row


@router.get("/businesses/{business_id}", response_model=AdminBizDetail)
def business(business_id: UUID, _: AdminUser, conn: Conn) -> dict:
    return _biz(conn, business_id)


def _tell_owner(conn: Connection, business_id: UUID, subject: str, text: str) -> None:
    o = conn.execute(
        "SELECT u.email, u.full_name FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = %s", (business_id,)
    ).fetchone()
    if o:
        send_notice(o["email"], o["full_name"], subject, text)


@router.post("/businesses/{business_id}/approve", response_model=AdminBizDetail)
def approve(business_id: UUID, body: AdminVerifyIn, admin: AdminUser, conn: Conn) -> dict:
    before = _biz(conn, business_id)
    conn.execute("SELECT verify_listing(%s, %s, %s)", (business_id, admin["id"], body.needs_checked))
    if before["status"] == "suspended":
        _log(conn, admin, f"Made {before['name']} live again")
        _tell_owner(conn, business_id, f"{before['name']} is live again", f"{before['name']} is visible to travellers on Romoa again.")
    else:
        _log(conn, admin, f"Approved {before['name']}" + (" (needs checked)" if body.needs_checked else ""))
        _tell_owner(
            conn,
            business_id,
            f"{before['name']} is live on Romoa",
            f"Good news: we checked {before['name']} and it is now live. Travellers can find it and book.",
        )
    return _biz(conn, business_id)


@router.post("/businesses/{business_id}/ask-changes", response_model=AdminBizDetail)
def ask_changes(business_id: UUID, body: AdminNoteIn, admin: AdminUser, conn: Conn) -> dict:
    before = _biz(conn, business_id)
    conn.execute("SELECT ask_listing_changes(%s, %s, %s)", (business_id, admin["id"], body.note))
    _log(conn, admin, f"Asked {before['name']} to fix: {body.note}")
    _tell_owner(
        conn,
        business_id,
        f"One thing to fix on {before['name']}",
        f"We checked {before['name']} and need one change before it can go live:\n\n{body.note}\n\n"
        "Open Romoa, fix it in Listings, and send it for checking again.",
    )
    return _biz(conn, business_id)


@router.post("/businesses/{business_id}/suspend", response_model=AdminBizDetail)
def suspend_business(business_id: UUID, admin: AdminUser, conn: Conn, body: AdminNoteIn | None = None) -> dict:
    before = _biz(conn, business_id)
    conn.execute("SELECT suspend_listing(%s, %s)", (business_id, admin["id"]))
    why = body.note if body else ""
    _log(conn, admin, f"Suspended {before['name']}" + (f": {why}" if why else ""))
    _tell_owner(
        conn,
        business_id,
        f"{before['name']} is paused on Romoa",
        f"{before['name']} is hidden from travellers for now"
        + (f" because: {why}" if why else "")
        + ".\nBookings already made are not affected. Reply to this email to talk to us.",
    )
    return _biz(conn, business_id)


# ---------- reports ----------
REPORT_SQL = """SELECT r.id, r.reason, r.created_at, (r.by_guest AND r.conversation_id IS NOT NULL) AS by_guest,
  r.outcome, r.resolved_at, ru.full_name AS resolved_by,
  COALESCE(c.traveller_id, bk.traveller_id) AS traveller_id, COALESCE(c.business_id, bk.business_id) AS business_id,
  COALESCE(r.conversation_id, (SELECT c2.id FROM conversations c2 WHERE c2.traveller_id = bk.traveller_id
                                 AND c2.business_id = bk.business_id)) AS conversation_id
  FROM guest_reports r
  LEFT JOIN conversations c ON c.id = r.conversation_id
  LEFT JOIN bookings bk ON bk.id = r.booking_id
  LEFT JOIN users ru ON ru.id = r.resolved_by"""


def _report_view(conn: Connection, r: dict) -> dict:
    t = conn.execute("SELECT full_name FROM users WHERE id = %s", (r["traveller_id"],)).fetchone()
    b = conn.execute("SELECT name, status, verified_at, owner_id FROM businesses WHERE id = %s", (r["business_id"],)).fetchone()
    traveller, place = (t["full_name"] if t else "A traveller"), (b["name"] if b else "A place")
    if r["by_guest"]:
        reporter, target, kind = f"{traveller} (traveller)", place, "business"
        n = conn.execute(
            """SELECT count(*)::int AS n FROM guest_reports g JOIN conversations c ON c.id = g.conversation_id
               WHERE c.business_id = %s AND g.by_guest AND g.id <> %s""",
            (r["business_id"], r["id"]),
        ).fetchone()["n"]
        booked = conn.execute(
            "SELECT count(*)::int AS n FROM bookings WHERE business_id = %s AND status IN ('held', 'checked_in', 'completed')",
            (r["business_id"],),
        ).fetchone()["n"]
        since = f"live since {b['verified_at']:%b %Y}" if b and b["verified_at"] else (b["status"] if b else "")
        history = f"{'First report about this place' if n == 0 else f'{n} earlier reports'} · {since} · {booked} bookings"
    else:
        reporter, target, kind = f"{place} (business)", f"Guest {traveller}", "traveller"
        n = conn.execute(
            """SELECT count(*)::int AS n FROM guest_reports g
               LEFT JOIN conversations c ON c.id = g.conversation_id LEFT JOIN bookings bk ON bk.id = g.booking_id
               WHERE COALESCE(c.traveller_id, bk.traveller_id) = %s
                 AND NOT (g.by_guest AND g.conversation_id IS NOT NULL) AND g.id <> %s""",
            (r["traveller_id"], r["id"]),
        ).fetchone()["n"]
        booked = conn.execute("SELECT count(*)::int AS n FROM bookings WHERE traveller_id = %s", (r["traveller_id"],)).fetchone()["n"]
        history = f"Guest has {booked} bookings · {'no earlier reports' if n == 0 else f'{n} earlier reports'}"
    lines = []
    if r["conversation_id"]:
        lines = conn.execute(
            """SELECT * FROM (SELECT CASE WHEN m.from_guest THEN %s ELSE %s END AS who, m.from_guest, m.body, m.created_at AS at, m.id
                              FROM messages m WHERE m.conversation_id = %s ORDER BY m.id DESC LIMIT 4) x ORDER BY id""",
            (traveller, place, r["conversation_id"]),
        ).fetchall()
    return {
        **r,
        "reporter": reporter,
        "target": target,
        "target_kind": kind,
        "history": history,
        "lines": lines,
        "business_id": r["business_id"] if kind == "business" else None,
    }


def _report(conn: Connection, report_id: int) -> dict:
    r = conn.execute(REPORT_SQL + " WHERE r.id = %s", (report_id,)).fetchone()
    if r is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "report_not_found", "Report not found.")
    return r


@router.get("/reports", response_model=AdminReportList)
def reports(_: AdminUser, conn: Conn, done: bool = False) -> dict:
    where = " WHERE r.outcome IS NOT NULL ORDER BY r.resolved_at DESC" if done else " WHERE r.outcome IS NULL ORDER BY r.created_at DESC"
    rows = conn.execute(REPORT_SQL + where + " LIMIT 100").fetchall()
    n = conn.execute("SELECT count(*)::int AS n FROM guest_reports WHERE outcome IS NULL").fetchone()["n"]
    return {"open": n, "items": [_report_view(conn, r) for r in rows]}


def _target_user(conn: Connection, r: dict) -> dict:
    if r["by_guest"]:
        return conn.execute(
            "SELECT u.id, u.email, u.full_name FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = %s", (r["business_id"],)
        ).fetchone()
    return conn.execute("SELECT id, email, full_name FROM users WHERE id = %s", (r["traveller_id"],)).fetchone()


@router.post("/reports/{report_id}/resolve", response_model=AdminReportOut)
def resolve(report_id: int, body: AdminResolveIn, admin: AdminUser, conn: Conn) -> dict:
    r = _report(conn, report_id)
    if r["outcome"] is not None:
        raise api_error(status.HTTP_409_CONFLICT, "already_resolved", "Someone already dealt with this report.")
    view = _report_view(conn, r)
    who = _target_user(conn, r)
    if body.outcome == "warn" and who:
        text = body.note or r["reason"]
        conn.execute("UPDATE users SET warned_at = now(), warning = %s WHERE id = %s", (text[:300], who["id"]))
        send_notice(
            who["email"],
            who["full_name"],
            "A warning from Romoa",
            f"We received a report about {'your business' if r['by_guest'] else 'your account'}: “{text}”.\n"
            "Please keep to Romoa's rules. Another report like this can lead to suspension.",
        )
    elif body.outcome == "suspend":
        if r["by_guest"]:
            st = conn.execute("SELECT status FROM businesses WHERE id = %s", (r["business_id"],)).fetchone()
            if st and st["status"] != "suspended":
                conn.execute("SELECT suspend_listing(%s, %s)", (r["business_id"], admin["id"]))
        elif who:
            conn.execute("UPDATE users SET suspended_at = now() WHERE id = %s AND role <> 'admin'", (who["id"],))
        if who:
            what = "your listing is hidden from travellers" if r["by_guest"] else "your account is suspended"
            send_notice(
                who["email"],
                who["full_name"],
                "Your listing is paused" if r["by_guest"] else "Your Romoa account is suspended",
                f"After a report (“{r['reason']}”), {what}.\nReply to this email if you think this is a mistake.",
            )
    conn.execute(
        "UPDATE guest_reports SET outcome = %s, resolved_at = now(), resolved_by = %s WHERE id = %s",
        (body.outcome, admin["id"], report_id),
    )
    verb = {"dismiss": "Dismissed a report about", "warn": "Warned", "suspend": "Suspended"}[body.outcome]
    _log(conn, admin, f"{verb} {view['target']} (report: {r['reason']})")
    return _report_view(conn, _report(conn, report_id))


@router.post("/reports/{report_id}/reopen", response_model=AdminReportOut)
def reopen(report_id: int, admin: AdminUser, conn: Conn) -> dict:
    """Undo: the report is open again, and a suspension it caused is lifted."""
    r = _report(conn, report_id)
    if r["outcome"] is None:
        return _report_view(conn, r)
    view = _report_view(conn, r)
    if r["outcome"] == "suspend":
        if r["by_guest"]:
            st = conn.execute("SELECT status, needs_verified FROM businesses WHERE id = %s", (r["business_id"],)).fetchone()
            if st and st["status"] == "suspended":
                conn.execute("SELECT verify_listing(%s, %s, %s)", (r["business_id"], admin["id"], st["needs_verified"]))
        else:
            conn.execute("UPDATE users SET suspended_at = NULL WHERE id = %s", (r["traveller_id"],))
    conn.execute("UPDATE guest_reports SET outcome = NULL, resolved_at = NULL, resolved_by = NULL WHERE id = %s", (report_id,))
    _log(conn, admin, f"Undid the decision on a report about {view['target']}")
    return _report_view(conn, _report(conn, report_id))


# ---------- bookings and refunds ----------
BK_COLS = """bk.id, bk.ref, u.full_name AS guest, b.name AS place, bk.check_in, bk.check_out, bk.total_cents, bk.refund_cents,
  bk.currency, bk.status"""
BK_FROM = "FROM bookings bk JOIN users u ON u.id = bk.traveller_id JOIN businesses b ON b.id = bk.business_id"


@router.get("/bookings", response_model=list[AdminBookingRow])
def bookings(_: AdminUser, conn: Conn, q: Annotated[str, Query(max_length=80)] = "") -> list[dict]:
    like = f"%{q.strip()}%"
    return conn.execute(
        f"""SELECT {BK_COLS} {BK_FROM}
            WHERE bk.status NOT IN ('pending_payment', 'expired')
              AND (%s = '' OR bk.ref ILIKE %s OR u.full_name ILIKE %s OR u.email ILIKE %s OR b.name ILIKE %s)
            ORDER BY bk.created_at DESC LIMIT 40""",
        (q.strip(), like, like, like, like),
    ).fetchall()


def _booking(conn: Connection, booking_id: UUID) -> dict:
    row = conn.execute(
        f"""SELECT {BK_COLS}, u.email AS guest_email, b.id AS place_id, bk.fee_cents, bk.payout_cents,
                   (SELECT p.provider FROM payments p WHERE p.booking_id = bk.id ORDER BY p.created_at LIMIT 1) AS paid_with
            {BK_FROM} WHERE bk.id = %s""",
        (booking_id,),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "booking_not_found", "Booking not found.")
    events = conn.execute(
        """SELECT e.note, e.to_status, e.at, a.full_name AS admin FROM booking_events e
           LEFT JOIN users a ON a.id = e.actor_id AND a.role = 'admin' WHERE e.booking_id = %s ORDER BY e.id""",
        (booking_id,),
    ).fetchall()
    row["events"] = [
        {
            "text": (e["note"] or e["to_status"].replace("_", " ").capitalize()) + (f" · by {e['admin']}" if e["admin"] else ""),
            "at": e["at"],
        }
        for e in events
    ]
    row["paid_with"] = {"card": "Card", "wallet": "Apple Pay / Google Pay", "paypal": "PayPal", "bank": "Bank transfer",
                       "mobile": "Mobile money", "test": "Test payment"}.get(row["paid_with"], row["paid_with"])
    row["can_refund"] = row["status"] in ("held", "checked_in") and row["refund_cents"] < row["total_cents"]
    row["refundable_cents"] = row["total_cents"] - row["refund_cents"] if row["can_refund"] else 0
    return row


@router.get("/bookings/{booking_id}", response_model=AdminBookingDetail)
def booking(booking_id: UUID, _: AdminUser, conn: Conn) -> dict:
    return _booking(conn, booking_id)


@router.post("/bookings/{booking_id}/refund-part", response_model=AdminBookingDetail)
def refund_part(booking_id: UUID, body: AdminRefundIn, admin: AdminUser, conn: Conn) -> dict:
    bk = _booking(conn, booking_id)
    cur = bk["currency"]
    note = body.note or f"Refunded {_money(body.amount_cents, cur)} by Romoa"
    conn.execute("SELECT admin_refund_part(%s, %s, %s, %s)", (booking_id, admin["id"], body.amount_cents, note))
    _log(conn, admin, f"Refunded {bk['ref']} ({_money(body.amount_cents, cur)})")
    send_notice(
        bk["guest_email"],
        bk["guest"],
        f"Refund for booking {bk['ref']}",
        f"Romoa refunded {_money(body.amount_cents, cur)} for your booking {bk['ref']} at {bk['place']}. "
        "It goes back the way you paid and can take a few days to show.",
    )
    _tell_owner(
        conn,
        bk["place_id"],
        f"Refund on booking {bk['ref']}",
        f"Romoa refunded the guest {_money(body.amount_cents, cur)} for booking {bk['ref']}. Your payout for it drops by the same amount.",
    )
    return _booking(conn, booking_id)


# ---------- payouts ----------
def _payout_rows(conn: Connection) -> dict:
    payday = _payday(date.today())
    rows = conn.execute(
        f"""SELECT b.owner_id, COALESCE(NULLIF(o.business_name, ''), o.full_name) AS name, o.payout,
                   sum(romoa_usd_cents(bk.payout_cents, bk.currency))::bigint AS cents,
                   string_agg(bk.currency || ':' || bk.payout_cents, ',') AS parts, s.sent_at
            FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN users o ON o.id = b.owner_id
            LEFT JOIN payouts_sent s ON s.owner_id = b.owner_id AND s.payday = %s
            WHERE {EARNED} AND bk.payout_cents > 0 AND {PAYDAY} = %s
              AND NOT {HELD_BACK}
            GROUP BY b.owner_id, o.business_name, o.full_name, o.payout, s.sent_at
            ORDER BY s.sent_at IS NOT NULL, cents DESC""",
        (payday, payday),
    ).fetchall()

    def local(parts: str) -> str:
        """What the place actually gets, in its own money: "KES 45,000" (or "KES 45,000 + TZS 120,000")."""
        by: dict[str, int] = {}
        for p in (parts or "").split(","):
            if ":" in p:
                cur, cents = p.split(":")
                by[cur] = by.get(cur, 0) + int(cents)
        return " + ".join(_money(c, cur) for cur, c in by.items())
    items = [
        {
            "owner_id": r["owner_id"],
            "name": r["name"],
            "cents": r["cents"],
            "local": local(r["parts"]),
            "payday": payday,
            "to": _mask(r["payout"])["masked"] if r["payout"].get("method") else "No payout details yet",
            "sent": r["sent_at"] is not None,
            "sent_at": r["sent_at"],
        }
        for r in rows
    ]
    return {"payday": payday, "items": items}


@router.get("/payouts", response_model=AdminPayouts)
def payouts(_: AdminUser, conn: Conn) -> dict:
    p = _payout_rows(conn)
    return {**p, "due_cents": sum(i["cents"] for i in p["items"] if not i["sent"]), "test_mode": get_settings().allow_test_payments}


@router.post("/payouts/mark", response_model=AdminPayouts)
def mark_payout(body: AdminPayoutIn, admin: AdminUser, conn: Conn) -> dict:
    p = _payout_rows(conn)
    item = next((i for i in p["items"] if str(i["owner_id"]) == str(body.owner_id) and i["payday"] == body.payday), None)
    if item is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "payout_not_found", "Nothing to pay this business on that day.")
    if body.sent:
        conn.execute(
            """INSERT INTO payouts_sent (owner_id, payday, cents, sent_by) VALUES (%s, %s, %s, %s)
               ON CONFLICT (owner_id, payday) DO UPDATE SET cents = EXCLUDED.cents, sent_at = now(), sent_by = EXCLUDED.sent_by""",
            (body.owner_id, body.payday, item["cents"], admin["id"]),
        )
        _log(conn, admin, f"Marked payout to {item['name']} as sent ({item['local'] or _money(item['cents'])})")
    else:
        conn.execute("DELETE FROM payouts_sent WHERE owner_id = %s AND payday = %s", (body.owner_id, body.payday))
        _log(conn, admin, f"Marked payout to {item['name']} as not sent")
    return payouts(admin, conn)


# ---------- admins ----------
@router.get("/admins", response_model=list[AdminPerson])
def admins(admin: AdminUser, conn: Conn) -> list[dict]:
    return conn.execute(
        """SELECT id, full_name AS name, email, admin_level AS level, last_seen_at, id = %s AS me, suspended_at IS NULL AS active
           FROM users WHERE role = 'admin' ORDER BY suspended_at IS NOT NULL, admin_level, full_name""",
        (admin["id"],),
    ).fetchall()


# ---------- older routes, kept for existing callers ----------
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
    _log(conn, admin, f"Approved {_listing(conn, listing_id)['name']}")
    return _listing(conn, listing_id)


@router.post("/listings/{listing_id}/suspend", response_model=ListingOut)
def suspend(listing_id: UUID, admin: AdminUser, conn: Conn) -> dict:
    conn.execute("SELECT suspend_listing(%s, %s)", (listing_id, admin["id"]))
    _log(conn, admin, f"Suspended {_listing(conn, listing_id)['name']}")
    return _listing(conn, listing_id)


@router.post("/bookings/{booking_id}/refund", response_model=BookingDetail)
def refund(booking_id: UUID, body: RefundIn, admin: AdminUser, conn: Conn) -> dict:
    conn.execute("SELECT admin_refund_booking(%s, %s, %s)", (booking_id, admin["id"], body.note))
    ref = conn.execute("SELECT ref, total_cents, currency FROM bookings WHERE id = %s", (booking_id,)).fetchone()
    _log(conn, admin, f"Refunded {ref['ref']} in full ({_money(ref['total_cents'], ref['currency'])})")
    return booking_detail(conn, booking_id)


@router.get("/settings/fee", response_model=FeeOut)
def get_fee(_: AdminUser, conn: Conn) -> FeeOut:
    bps = _fee_bps(conn)
    return FeeOut(bps=bps, percent=bps / 100)


@router.put("/settings/fee", response_model=FeeOut)
def set_fee(body: FeeIn, admin: OwnerAdmin, conn: Conn) -> FeeOut:
    old = _fee_bps(conn)
    conn.execute(
        """INSERT INTO settings (key, value) VALUES ('platform_fee_bps', to_jsonb(%s::int))
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value""",
        (body.bps,),
    )
    if old != body.bps:
        _log(conn, admin, f"Changed the booking fee {old / 100:g}% → {body.bps / 100:g}%")
    return FeeOut(bps=body.bps, percent=body.bps / 100)


@router.post("/jobs/expire-pending", response_model=ExpiredOut)
def expire_pending(_: AdminUser, conn: Conn) -> ExpiredOut:
    """Expire unpaid bookings whose 15-minute hold ran out. A scheduler calls this every few minutes."""
    row = conn.execute("SELECT expire_pending_bookings() AS n").fetchone()
    return ExpiredOut(expired=row["n"])
