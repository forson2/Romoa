"""More of the admin section: the day at a glance, money, disputes, help desk, people, place health,
travel alerts and analytics. Every route needs a signed-in admin; every change is written to admin_log.
"""

from __future__ import annotations

import csv
import io
from datetime import date, timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, Response, status
from psycopg import Connection

from ..config import get_settings
from ..deps import AdminUser, Conn, api_error
from ..mailer import send_notice
from ..schemas import (
    AdminAnalytics,
    AdminDecideIn,
    AdminDisputeDetail,
    AdminDisputeList,
    AdminHealth,
    AdminHelpDetail,
    AdminHelpList,
    AdminHelpReplyIn,
    AdminMoney,
    AdminNoteIn,
    AdminPersonDetail,
    AdminPersonRow,
    AdminToday,
    AlertIn,
    AlertOut,
    AlertReach,
    PeopleTab,
)
from .admin import EARNED, PAID, PAYDAY, _fee_bps, _log, _money, _payday, payouts
from .biz_tools import HELD_BACK
from .help import messages as help_messages

router = APIRouter(prefix="/admin", tags=["admin"])

# Held back from payouts: an open dispute, or an open complaint from the guest about the booking.
DISPUTED = HELD_BACK


def _day(d: date) -> str:
    """Fri 18 Dec (works on every platform, unlike %-d)."""
    return f"{d:%a} {d.day} {d:%b}"


def _hours_label(h: int | None) -> str | None:
    if h is None:
        return None
    if h < 1:
        return "just now"
    return f"{h} h" if h < 48 else f"{h // 24} days"


# ---------- money ----------
def _held(conn: Connection) -> list[dict]:
    """Bookings whose money Romoa still holds: paid, not refunded in full, payout not sent yet. Amounts in US cents.
    Paydays before this week's were settled outside the app before payouts were tracked, so they are left out."""
    return conn.execute(
        f"""SELECT bk.id, bk.ref, bk.business_id, b.name, b.owner_id, o.payout <> '{{}}'::jsonb AS payout_set,
                   romoa_usd_cents(bk.total_cents - bk.refund_cents, bk.currency) AS kept,
                   romoa_usd_cents(bk.fee_cents, bk.currency) AS fee_cents,
                   romoa_usd_cents(bk.payout_cents, bk.currency) AS payout_cents, {PAYDAY} AS payday,
                   {DISPUTED} AS disputed
            FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN users o ON o.id = b.owner_id
            LEFT JOIN payouts_sent s ON s.owner_id = b.owner_id AND s.payday = {PAYDAY}
            WHERE {PAID} AND bk.total_cents > bk.refund_cents AND s.owner_id IS NULL
              AND (bk.status IN ('held', 'checked_in') OR {EARNED})
              AND ({PAYDAY} >= %s OR {DISPUTED})""",
        (_payday(date.today()),),
    ).fetchall()


@router.get("/money", response_model=AdminMoney)
def money(admin: AdminUser, conn: Conn) -> dict:
    rows = _held(conn)
    clear = [r for r in rows if not r["disputed"]]
    hold = [r for r in rows if r["disputed"]]
    places: dict[UUID, dict] = {}
    for r in rows:
        p = places.setdefault(
            r["business_id"],
            {"business_id": r["business_id"], "name": r["name"], "bookings": 0, "held_cents": 0, "fee_cents": 0, "gets_cents": 0,
             "paydays": set(), "hold": False, "details": not r["payout_set"]},
        )
        p["bookings"] += 1
        p["held_cents"] += r["kept"]
        p["fee_cents"] += r["fee_cents"]
        p["gets_cents"] += r["payout_cents"]
        p["hold"] |= r["disputed"]
        if not r["disputed"]:
            p["paydays"].add(r["payday"])
    out = []
    for p in sorted(places.values(), key=lambda x: -x["held_cents"]):
        flag = "hold" if p["hold"] else "details" if p["details"] else "ok"
        nxt = min(p["paydays"]) if p["paydays"] else None
        when = {"hold": "On hold · dispute or complaint", "details": "Needs payout details"}.get(flag) or (_day(nxt) if nxt else "")
        out.append({k: v for k, v in p.items() if k not in ("paydays", "hold", "details")} | {"when": when, "flag": flag})
    days: dict[date, int] = {}
    for r in clear:
        days[r["payday"]] = days.get(r["payday"], 0) + r["payout_cents"]
    months = conn.execute(
        f"""SELECT to_char(m, 'Mon') AS label,
                   (SELECT COALESCE(sum(romoa_usd_cents(bk.fee_cents, bk.currency)), 0) FROM bookings bk
                    WHERE {PAID} AND date_trunc('month', bk.created_at) = m)::bigint AS cents
            FROM generate_series(date_trunc('month', current_date) - interval '6 months', date_trunc('month', current_date),
                                 interval '1 month') m ORDER BY m"""
    ).fetchall()
    return {
        "holding_cents": sum(r["kept"] for r in rows),
        "holding_count": len(rows),
        "to_places_cents": sum(r["payout_cents"] for r in clear),
        "fee_cents": sum(r["fee_cents"] for r in clear),
        "on_hold_cents": sum(r["kept"] for r in hold),
        "on_hold_count": len(hold),
        "fee_percent": _fee_bps(conn) / 100,
        "places": out[:40],
        "upcoming": [{"payday": d, "cents": c} for d, c in sorted(days.items())[:4]],
        "months": months,
        "payouts": payouts(admin, conn),
        "test_mode": get_settings().allow_test_payments,
    }


@router.get("/money/statement")
def statement(_: AdminUser, conn: Conn, month: Annotated[str, Query(pattern=r"^\d{4}-\d{2}$")] = "") -> Response:
    """Every paid booking of a month with its fee, refund and payout, as CSV."""
    start = date.fromisoformat(f"{month}-01") if month else date.today().replace(day=1)
    end = (start + timedelta(days=32)).replace(day=1)
    rows = conn.execute(
        f"""SELECT bk.created_at::date AS day, bk.ref, b.name AS place, u.full_name AS guest, bk.status, bk.currency,
                   bk.total_cents, bk.refund_cents, bk.fee_cents, bk.payout_cents, {PAYDAY} AS payday,
                   s.sent_at IS NOT NULL AS sent
            FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN users u ON u.id = bk.traveller_id
            LEFT JOIN payouts_sent s ON s.owner_id = b.owner_id AND s.payday = {PAYDAY}
            WHERE {PAID} AND bk.created_at >= %s AND bk.created_at < %s ORDER BY bk.created_at""",
        (start, end),
    ).fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date", "Booking", "Place", "Guest", "Status", "Currency", "Paid", "Refunded", "Romoa fee", "To the place", "Payday", "Payout sent"])
    for r in rows:
        w.writerow([r["day"], r["ref"], r["place"], r["guest"], r["status"], r["currency"], f"{r['total_cents'] / 100:.2f}",
                    f"{r['refund_cents'] / 100:.2f}", f"{r['fee_cents'] / 100:.2f}", f"{r['payout_cents'] / 100:.2f}", r["payday"],
                    "yes" if r["sent"] else "no"])
    name = f"romoa-statement-{start:%Y-%m}.csv"
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}"'})


# ---------- disputes ----------
DISPUTE_ROW = f"""SELECT dp.id, dp.booking_id, bk.ref, u.full_name AS guest, b.name AS place, dp.reason, dp.status,
  (bk.total_cents - bk.refund_cents) AS held_cents, bk.currency, dp.ask, dp.ask_cents, dp.outcome, dp.refund_cents, dp.created_at, dp.decided_at
  FROM disputes dp JOIN bookings bk ON bk.id = dp.booking_id JOIN businesses b ON b.id = bk.business_id
  JOIN users u ON u.id = bk.traveller_id"""


@router.get("/disputes", response_model=AdminDisputeList)
def disputes(_: AdminUser, conn: Conn, tab: Literal["open", "decided"] = "open") -> dict:
    where = "dp.status IN ('open', 'answered') ORDER BY dp.status = 'answered' DESC, dp.created_at" if tab == "open" else (
        "dp.status IN ('decided', 'withdrawn') ORDER BY dp.decided_at DESC NULLS LAST"
    )
    c = conn.execute(
        """SELECT count(*) FILTER (WHERE dp.status IN ('open', 'answered'))::int AS open,
                  count(*) FILTER (WHERE dp.status = 'decided')::int AS decided,
                  COALESCE(sum(romoa_usd_cents(bk.total_cents - bk.refund_cents, bk.currency))
                           FILTER (WHERE dp.status IN ('open', 'answered')), 0)::bigint AS held
           FROM disputes dp JOIN bookings bk ON bk.id = dp.booking_id"""
    ).fetchone()
    return {"held_cents": c["held"], "open": c["open"], "decided": c["decided"], "items": conn.execute(f"{DISPUTE_ROW} WHERE {where} LIMIT 100").fetchall()}


def _dispute_detail(conn: Connection, dispute_id: int) -> dict:
    row = conn.execute(
        f"""SELECT x.*, dp2.guest_text, dp2.guest_photos, dp2.place_text, dp2.place_offer_cents, dp2.place_photos, dp2.payer,
                   dp2.decision_note, a.full_name AS decided_by, bk.business_id, bk.check_in, bk.check_out, bk.currency,
                   bk.total_cents, bk.fee_cents, bk.payout_cents, r.name AS room_name, bk.room_price_cents, bk.traveller_id,
                   b.verified_at
            FROM ({DISPUTE_ROW} WHERE dp.id = %s) x
            JOIN disputes dp2 ON dp2.id = x.id JOIN bookings bk ON bk.id = x.booking_id JOIN rooms r ON r.id = bk.room_id
            JOIN businesses b ON b.id = bk.business_id LEFT JOIN users a ON a.id = dp2.decided_by""",
        (dispute_id,),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "dispute_not_found", "Dispute not found.")
    g = conn.execute(
        """SELECT (SELECT count(*) FROM bookings WHERE traveller_id = %(t)s AND status NOT IN ('pending_payment', 'expired'))::int AS trips,
                  (SELECT count(*) FROM disputes d JOIN bookings k ON k.id = d.booking_id WHERE k.traveller_id = %(t)s AND d.id <> %(d)s)::int AS n""",
        {"t": row["traveller_id"], "d": dispute_id},
    ).fetchone()
    p = conn.execute(
        """SELECT count(*)::int AS n FROM disputes d JOIN bookings k ON k.id = d.booking_id WHERE k.business_id = %s AND d.id <> %s""",
        (row["business_id"], dispute_id),
    ).fetchone()
    row["guest_note"] = f"{g['trips']} {'booking' if g['trips'] == 1 else 'bookings'} · " + (
        "no past disputes" if g["n"] == 0 else f"{g['n']} earlier {'dispute' if g['n'] == 1 else 'disputes'}"
    )
    row["place_note"] = (f"live since {row['verified_at']:%b %Y} · " if row["verified_at"] else "") + (
        "no earlier disputes" if p["n"] == 0 else f"{p['n']} earlier {'dispute' if p['n'] == 1 else 'disputes'}"
    )
    row["lines"] = conn.execute(
        """SELECT * FROM (SELECT CASE WHEN m.from_guest THEN %s ELSE %s END AS who, m.from_guest, m.body, m.created_at AS at, m.id
                          FROM messages m JOIN conversations c ON c.id = m.conversation_id
                          WHERE c.traveller_id = %s AND c.business_id = %s ORDER BY m.id DESC LIMIT 6) x ORDER BY id""",
        (row["guest"], row["place"], row["traveller_id"], row["business_id"]),
    ).fetchall()
    row["events"] = [
        {"text": e["note"] or e["to_status"].replace("_", " ").capitalize(), "at": e["at"]}
        for e in conn.execute("SELECT note, to_status, at FROM booking_events WHERE booking_id = %s ORDER BY id", (row["booking_id"],))
    ]
    row["fee_percent"] = _fee_bps(conn) / 100
    return row


@router.get("/disputes/{dispute_id}", response_model=AdminDisputeDetail)
def dispute(dispute_id: int, _: AdminUser, conn: Conn) -> dict:
    return _dispute_detail(conn, dispute_id)


@router.post("/disputes/{dispute_id}/decide", response_model=AdminDisputeDetail)
def decide(dispute_id: int, body: AdminDecideIn, admin: AdminUser, conn: Conn) -> dict:
    d = _dispute_detail(conn, dispute_id)
    left = d["held_cents"]
    # The three ready-made choices work the amount out here; only "custom" takes the amount as sent.
    refund = {"guest": left, "place": 0, "split": round(left / 2)}.get(body.outcome, body.refund_cents)
    body = body.model_copy(update={"refund_cents": refund})
    conn.execute(
        "SELECT decide_dispute(%s, %s, %s, %s, %s, %s)", (dispute_id, admin["id"], body.outcome, body.refund_cents, body.payer, body.note)
    )
    back = _money(body.refund_cents, d["currency"]) if body.refund_cents else "no refund"
    _log(conn, admin, f"Decided {d['ref']}: {back}" + (" (paid by Romoa)" if body.refund_cents and body.payer == "romoa" else ""))
    people = conn.execute(
        """SELECT g.email AS g_email, g.full_name AS g_name, o.email AS o_email, o.full_name AS o_name
           FROM bookings bk JOIN users g ON g.id = bk.traveller_id JOIN businesses b ON b.id = bk.business_id
           JOIN users o ON o.id = b.owner_id WHERE bk.id = %s""",
        (d["booking_id"],),
    ).fetchone()
    money_line = (
        f"Romoa is giving you back {_money(body.refund_cents, d['currency'])}. It goes back the way you paid and can take a few days to show."
        if body.refund_cents else "There is no refund for this booking."
    )
    send_notice(people["g_email"], people["g_name"], f"Our decision on booking {d['ref']}", f"{body.note}\n\n{money_line}")
    place_line = (
        f"The guest gets {_money(body.refund_cents, d['currency'])} back" + (", paid by Romoa, so your payout stays the same." if body.payer == "romoa"
                                                             else ", so your payout for this booking drops by that amount.")
        if body.refund_cents else "There is no refund, so you are paid in full on the next payday."
    )
    send_notice(people["o_email"], people["o_name"], f"Our decision on booking {d['ref']}", f"{body.note}\n\n{place_line}")
    return _dispute_detail(conn, dispute_id)


# ---------- help desk ----------
HELP_ROW = """SELECT t.id, t.kind, t.subject, u.full_name AS name, t.mode, t.topic, t.wants, t.urgent, t.photos,
  COALESCE(u.phone, '') AS phone,
  COALESCE((SELECT CASE WHEN bk.traveller_id = t.user_id THEN b.name ELSE g.full_name END
            FROM bookings bk JOIN businesses b ON b.id = bk.business_id JOIN users g ON g.id = bk.traveller_id
            WHERE t.booking_ref <> '' AND bk.ref = t.booking_ref LIMIT 1), '') AS about,
  CASE WHEN u.role = 'business' THEN 'Business' ELSE 'Traveller' END AS who, t.booking_ref, t.status, t.created_at, t.last_at,
  COALESCE((SELECT NOT m.from_staff FROM help_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1), true) AS waiting,
  (t.assigned_to = %(me)s) IS TRUE AS assigned_to_me, a.full_name AS assigned_name,
  COALESCE((SELECT left(m.body, 140) FROM help_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1), '') AS preview,
  t.user_id, u.email
  FROM help_tickets t JOIN users u ON u.id = t.user_id LEFT JOIN users a ON a.id = t.assigned_to"""


@router.get("/help", response_model=AdminHelpList)
def help_desk(
    admin: AdminUser,
    conn: Conn,
    tab: Literal["open", "mine", "solved"] = "open",
    kind: Literal["all", "booking", "payment", "account", "listing", "other"] = "all",
    mode: Literal["all", "question", "complaint"] = "all",
    who: Literal["all", "traveller", "business"] = "all",
    urgent: bool = False,
) -> dict:
    where = {"open": "t.status = 'open'", "mine": "t.status = 'open' AND t.assigned_to = %(me)s", "solved": "t.status = 'solved'"}[tab]
    order = "t.solved_at DESC" if tab == "solved" else "t.urgent DESC, waiting DESC, t.last_at"
    items = conn.execute(
        f"""{HELP_ROW} WHERE {where} AND (%(kind)s = 'all' OR t.kind = %(kind)s) AND (%(mode)s = 'all' OR t.mode = %(mode)s)
              AND (%(who)s = 'all' OR (u.role = 'business') = (%(who)s = 'business')) AND (NOT %(urgent)s OR t.urgent)
            ORDER BY {order} LIMIT 100""",
        {"me": admin["id"], "kind": kind, "mode": mode, "who": who, "urgent": urgent},
    ).fetchall()
    s = conn.execute(
        """SELECT count(*) FILTER (WHERE status = 'open')::int AS open,
                  count(*) FILTER (WHERE status = 'open' AND mode = 'complaint')::int AS complaints,
                  count(*) FILTER (WHERE status = 'open' AND mode = 'complaint' AND urgent)::int AS urgent,
                  count(*) FILTER (WHERE status = 'open' AND assigned_to = %s)::int AS mine,
                  count(*) FILTER (WHERE status = 'solved' AND solved_at >= current_date)::int AS solved_today,
                  round(avg(extract(epoch FROM first_reply_at - created_at) / 60)
                        FILTER (WHERE first_reply_at > now() - interval '30 days'))::int AS first_reply_minutes
           FROM help_tickets""",
        (admin["id"],),
    ).fetchone()
    return {**s, "items": items}


def _help(conn: Connection, ticket_id: int, admin: dict) -> dict:
    row = conn.execute(f"{HELP_ROW} WHERE t.id = %(id)s", {"me": admin["id"], "id": ticket_id}).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "ticket_not_found", "Question not found.")
    row["messages"] = help_messages(conn, ticket_id, admin["id"])
    return row


@router.get("/help/{ticket_id}", response_model=AdminHelpDetail)
def help_ticket(ticket_id: int, admin: AdminUser, conn: Conn) -> dict:
    return _help(conn, ticket_id, admin)


@router.post("/help/{ticket_id}/reply", response_model=AdminHelpDetail)
def help_reply(ticket_id: int, body: AdminHelpReplyIn, admin: AdminUser, conn: Conn) -> dict:
    t = _help(conn, ticket_id, admin)
    conn.execute("INSERT INTO help_messages (ticket_id, sender_id, from_staff, body) VALUES (%s, %s, true, %s)", (ticket_id, admin["id"], body.body))
    conn.execute(
        """UPDATE help_tickets SET last_at = now(), first_reply_at = COALESCE(first_reply_at, now()),
             assigned_to = COALESCE(assigned_to, %s),
             status = CASE WHEN %s THEN 'solved' ELSE 'open' END, solved_at = CASE WHEN %s THEN now() END
           WHERE id = %s""",
        (admin["id"], body.solve, body.solve, ticket_id),
    )
    _log(conn, admin, f"Answered {t['name']}: {t['subject']}" + (" (solved)" if body.solve else ""))
    send_notice(t["email"], t["name"], f"Romoa answered: {t['subject']}", f"{body.body}\n\nOpen Romoa, then Help, to reply.")
    return _help(conn, ticket_id, admin)


@router.post("/help/{ticket_id}/status", response_model=AdminHelpDetail)
def help_status(ticket_id: int, admin: AdminUser, conn: Conn, solved: bool = True) -> dict:
    t = _help(conn, ticket_id, admin)
    conn.execute(
        "UPDATE help_tickets SET status = %s, solved_at = CASE WHEN %s THEN now() END WHERE id = %s",
        ("solved" if solved else "open", solved, ticket_id),
    )
    _log(conn, admin, f"{'Solved' if solved else 'Opened again'}: {t['subject']}")
    return _help(conn, ticket_id, admin)


@router.post("/help/{ticket_id}/take", response_model=AdminHelpDetail)
def help_take(ticket_id: int, admin: AdminUser, conn: Conn) -> dict:
    _help(conn, ticket_id, admin)
    conn.execute("UPDATE help_tickets SET assigned_to = %s WHERE id = %s", (admin["id"], ticket_id))
    return _help(conn, ticket_id, admin)


# ---------- people ----------
PERSON_COLS = """u.id, u.full_name AS name, u.email, u.role, u.business_name, u.city, u.created_at,
  u.suspended_at IS NOT NULL AS suspended, u.warned_at IS NOT NULL AS warned,
  CASE WHEN u.role = 'business' THEN
    (SELECT count(*) FROM guest_reports g JOIN conversations c ON c.id = g.conversation_id JOIN businesses b ON b.id = c.business_id
     WHERE b.owner_id = u.id AND g.by_guest)
  ELSE
    (SELECT count(*) FROM guest_reports g LEFT JOIN conversations c ON c.id = g.conversation_id LEFT JOIN bookings k ON k.id = g.booking_id
     WHERE COALESCE(c.traveller_id, k.traveller_id) = u.id AND NOT (g.by_guest AND g.conversation_id IS NOT NULL))
  END::int AS reports,
  CASE WHEN u.role = 'business' THEN
    (SELECT count(*) FROM bookings k JOIN businesses b ON b.id = k.business_id WHERE b.owner_id = u.id AND k.status NOT IN ('pending_payment', 'expired'))
  ELSE (SELECT count(*) FROM bookings k WHERE k.traveller_id = u.id AND k.status NOT IN ('pending_payment', 'expired')) END::int AS bookings"""


@router.get("/people", response_model=list[AdminPersonRow])
def people(_: AdminUser, conn: Conn, tab: PeopleTab = "travellers", q: Annotated[str, Query(max_length=80)] = "") -> list[dict]:
    q = q.strip()
    if q:
        like = f"%{q}%"
        return conn.execute(
            f"""SELECT {PERSON_COLS} FROM users u WHERE u.role <> 'admin'
                  AND (u.full_name ILIKE %s OR u.email ILIKE %s OR u.business_name ILIKE %s OR u.phone ILIKE %s)
                ORDER BY u.created_at DESC LIMIT 40""",
            (like, like, like, like),
        ).fetchall()
    if tab == "flagged":
        return conn.execute(
            f"""SELECT * FROM (SELECT {PERSON_COLS} FROM users u WHERE u.role <> 'admin') x
                WHERE suspended OR warned OR reports > 0 ORDER BY suspended DESC, reports DESC, name LIMIT 60"""
        ).fetchall()
    role = "business" if tab == "business" else "traveller"
    return conn.execute(f"SELECT {PERSON_COLS} FROM users u WHERE u.role = %s ORDER BY u.created_at DESC LIMIT 60", (role,)).fetchall()


def _person(conn: Connection, user_id: UUID) -> dict:
    row = conn.execute(
        f"""SELECT {PERSON_COLS}, u.phone, u.email_verified_at IS NOT NULL AS email_verified, u.warning, u.warned_at, u.suspended_at,
                   (SELECT count(*) FROM trips t WHERE t.user_id = u.id)::int AS trips,
                   (SELECT count(*) FROM businesses b WHERE b.owner_id = u.id)::int AS places,
                   (SELECT count(*) FROM bookings k WHERE k.traveller_id = u.id AND k.refund_cents > 0)::int AS refunds,
                   (SELECT count(*) FROM disputes d JOIN bookings k ON k.id = d.booking_id JOIN businesses b ON b.id = k.business_id
                    WHERE k.traveller_id = u.id OR b.owner_id = u.id)::int AS disputes
            FROM users u WHERE u.id = %s AND u.role <> 'admin'""",
        (user_id,),
    ).fetchone()
    if row is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "person_not_found", "Account not found.")
    sig: list[dict] = []
    if row["suspended"]:
        sig.append({"text": f"Suspended {row['suspended_at'].day} {row['suspended_at']:%b %Y} · can't sign in", "tone": "red"})
    sig.append({"text": "Email checked" if row["email_verified"] else "Email not checked yet", "tone": "green" if row["email_verified"] else "amber"})
    if row["warned"]:
        sig.append({"text": f"Warned {row['warned_at'].day} {row['warned_at']:%b}: {row['warning']}", "tone": "amber"})
    if row["reports"]:
        sig.append({"text": f"{row['reports']} {'report' if row['reports'] == 1 else 'reports'} about them", "tone": "red" if row["reports"] > 1 else "amber"})
    if row["disputes"]:
        sig.append({"text": f"{row['disputes']} {'dispute' if row['disputes'] == 1 else 'disputes'}", "tone": "amber"})
    if row["role"] == "business":
        docs = conn.execute("SELECT count(*)::int AS n FROM business_documents WHERE owner_id = %s", (user_id,)).fetchone()["n"]
        sig.append({"text": f"Documents uploaded: {docs} of 3", "tone": "green" if docs >= 3 else "amber"})
    elif row["bookings"] and not row["reports"] and not row["disputes"]:
        sig.append({"text": f"{row['bookings']} bookings with no problems", "tone": "green"})
    row["signals"] = sig
    return row


@router.get("/people/{user_id}", response_model=AdminPersonDetail)
def person(user_id: UUID, _: AdminUser, conn: Conn) -> dict:
    return _person(conn, user_id)


@router.post("/people/{user_id}/warn", response_model=AdminPersonDetail)
def warn_person(user_id: UUID, body: AdminNoteIn, admin: AdminUser, conn: Conn) -> dict:
    p = _person(conn, user_id)
    conn.execute("UPDATE users SET warned_at = now(), warning = %s WHERE id = %s", (body.note, user_id))
    send_notice(p["email"], p["name"], "A warning from Romoa", f"{body.note}\n\nPlease keep to Romoa's rules. Another problem like this can lead to suspension.")
    _log(conn, admin, f"Warned {p['name']}: {body.note}")
    return _person(conn, user_id)


@router.post("/people/{user_id}/suspend", response_model=AdminPersonDetail)
def suspend_person(user_id: UUID, body: AdminNoteIn, admin: AdminUser, conn: Conn) -> dict:
    p = _person(conn, user_id)
    conn.execute("UPDATE users SET suspended_at = now() WHERE id = %s", (user_id,))
    # A suspended owner can't look after guests, so their live places are paused too.
    for b in conn.execute("SELECT id FROM businesses WHERE owner_id = %s AND status = 'verified'", (user_id,)).fetchall():
        conn.execute("SELECT suspend_listing(%s, %s)", (b["id"], admin["id"]))
    send_notice(p["email"], p["name"], "Your Romoa account is suspended", f"{body.note}\n\nReply to this email if you think this is a mistake.")
    _log(conn, admin, f"Suspended {p['name']}: {body.note}")
    return _person(conn, user_id)


@router.post("/people/{user_id}/unsuspend", response_model=AdminPersonDetail)
def unsuspend_person(user_id: UUID, admin: AdminUser, conn: Conn) -> dict:
    p = _person(conn, user_id)
    conn.execute("UPDATE users SET suspended_at = NULL WHERE id = %s", (user_id,))
    send_notice(p["email"], p["name"], "Your Romoa account is open again", "You can sign in to Romoa again.")
    _log(conn, admin, f"Lifted the suspension on {p['name']}")
    return _person(conn, user_id)


# ---------- place health ----------
_TIPS = {
    "Answer speed": "Answers are slow. Turning on booking alerts on their phone usually fixes this within a week.",
    "Cancellations": "The place turns down or cancels too many bookings. Ask them to keep their calendar up to date.",
    "Reviews": "Recent reviews are low. Clearer room photos and titles help guests know what they are booking.",
    "Reports": "Reports pull it down most. A month with no reports and quick answers brings it back up.",
}


def _health_rows(conn: Connection) -> list[dict]:
    rows = conn.execute(
        """SELECT b.id, b.name, b.kind, d.city, b.status, o.warned_at,
             (SELECT avg(LEAST(24, extract(epoch FROM COALESCE(
                 (SELECT min(r.created_at) FROM messages r WHERE r.conversation_id = m.conversation_id AND NOT r.from_guest
                    AND r.created_at > m.created_at), now()) - m.created_at) / 3600))
              FROM messages m JOIN conversations c ON c.id = m.conversation_id
              WHERE c.business_id = b.id AND m.from_guest AND m.created_at > now() - interval '90 days'
                AND m.created_at < now() - interval '1 hour')::float8 AS hours,
             (SELECT count(*) FROM bookings k WHERE k.business_id = b.id AND k.created_at > now() - interval '180 days'
                AND k.status NOT IN ('pending_payment', 'expired'))::int AS booked,
             (SELECT count(*) FROM bookings k WHERE k.business_id = b.id AND k.created_at > now() - interval '180 days'
                AND k.decline_reason IS NOT NULL AND k.decline_reason <> '')::int AS turned_down,
             (SELECT avg(rating)::float8 FROM (SELECT rating FROM reviews v WHERE v.business_id = b.id ORDER BY v.created_at DESC LIMIT 20) x) AS stars,
             (SELECT count(*) FROM guest_reports g JOIN conversations c ON c.id = g.conversation_id
              WHERE c.business_id = b.id AND g.by_guest AND g.created_at > now() - interval '60 days')::int
             + (SELECT count(*) FROM disputes dp JOIN bookings k ON k.id = dp.booking_id
              WHERE k.business_id = b.id AND dp.outcome IN ('guest', 'split', 'custom') AND dp.payer = 'place'
                AND dp.decided_at > now() - interval '60 days')::int AS problems
           FROM businesses b JOIN users o ON o.id = b.owner_id LEFT JOIN destinations d ON d.id = b.destination_id
           WHERE b.status IN ('verified', 'suspended')"""
    ).fetchall()
    out = []
    for r in rows:
        h = r["hours"]
        speed = 100 if h is None or h <= 1 else max(0, round(100 - (h - 1) * 100 / 23))
        rate = r["turned_down"] / r["booked"] if r["booked"] else 0
        cancel = max(0, round(100 - rate * 400))
        stars = round((r["stars"] - 1) / 4 * 100) if r["stars"] is not None else 80
        probs = {0: 100, 1: 60, 2: 30}.get(r["problems"], 0)
        parts = [
            {"label": "Answer speed", "weight": 25, "score": speed,
             "note": "no messages yet" if h is None else f"avg {round(h * 60)} min" if h < 1 else f"avg {h:.0f} h"},
            {"label": "Cancellations", "weight": 25, "score": cancel, "note": f"{r['turned_down']} of {r['booked']}" if r["booked"] else "no bookings yet"},
            {"label": "Reviews", "weight": 30, "score": stars, "note": f"{r['stars']:.1f} stars" if r["stars"] is not None else "no reviews yet"},
            {"label": "Reports", "weight": 20, "score": probs, "note": "none" if not r["problems"] else f"{r['problems']} in 60 days"},
        ]
        score = round(sum(p["score"] * p["weight"] for p in parts) / 100)
        low = min(parts, key=lambda p: p["score"])
        good = low["score"] >= 85
        out.append({
            "id": r["id"], "name": r["name"], "kind": r["kind"], "city": r["city"], "status": r["status"], "score": score,
            "why": "Doing well across the board" if good else f"{low['label']}: {low['note']}",
            "tip": "Nothing to fix. A good place to feature on Home." if good else _TIPS[low["label"]],
            "parts": parts, "warned_at": r["warned_at"],
        })
    return out


@router.get("/health", response_model=AdminHealth)
def health(_: AdminUser, conn: Conn, tab: Literal["low", "hidden", "all"] = "low") -> dict:
    rows = _health_rows(conn)
    live = [r for r in rows if r["status"] == "verified"]
    bands = [("Under 45", 0, 45), ("45–59", 45, 60), ("60–69", 60, 70), ("70–84", 70, 85), ("85+", 85, 101)]
    items = {
        "low": [r for r in live if r["score"] < 70],
        "hidden": [r for r in rows if r["status"] == "suspended"],
        "all": rows,
    }[tab]
    return {
        "average": round(sum(r["score"] for r in live) / len(live)) if live else None,
        "live": len(live),
        "bands": [{"label": b[0], "n": sum(1 for r in live if b[1] <= r["score"] < b[2])} for b in bands],
        "items": sorted(items, key=lambda r: r["score"]),
    }


@router.post("/health/{business_id}/warn", response_model=AdminHealth)
def warn_place(business_id: UUID, body: AdminNoteIn, admin: AdminUser, conn: Conn) -> dict:
    b = conn.execute(
        "SELECT b.name, u.id AS owner_id, u.email, u.full_name FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = %s",
        (business_id,),
    ).fetchone()
    if b is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "listing_not_found", "Business not found.")
    conn.execute("UPDATE users SET warned_at = now(), warning = %s WHERE id = %s", (body.note, b["owner_id"]))
    send_notice(b["email"], b["full_name"], f"How {b['name']} is doing on Romoa", f"{body.note}\n\nIf it doesn't get better, the place may be hidden from travellers.")
    _log(conn, admin, f"Sent a health warning to {b['name']}")
    return health(admin, conn, "low")


# ---------- travel alerts ----------
def _alert_people(conn: Connection, dest_id: int, now: bool, soon: bool, biz: bool) -> dict[str, list]:
    """Who an alert reaches: travellers there now, arriving in the next 7 days, and owners of places there."""
    def q(sql: str) -> list:
        return [r["id"] for r in conn.execute(sql, {"d": dest_id}).fetchall()]
    there = q(
        """SELECT DISTINCT t.user_id AS id FROM trips t WHERE t.destination_id = %(d)s AND t.start_date <= current_date AND t.end_date >= current_date
           UNION SELECT DISTINCT k.traveller_id FROM bookings k JOIN businesses b ON b.id = k.business_id
           WHERE b.destination_id = %(d)s AND k.status IN ('held', 'checked_in') AND k.check_in <= current_date AND k.check_out >= current_date"""
    ) if now else []
    coming = q(
        """SELECT DISTINCT t.user_id AS id FROM trips t WHERE t.destination_id = %(d)s AND t.start_date > current_date AND t.start_date <= current_date + 7
           UNION SELECT DISTINCT k.traveller_id FROM bookings k JOIN businesses b ON b.id = k.business_id
           WHERE b.destination_id = %(d)s AND k.status = 'held' AND k.check_in > current_date AND k.check_in <= current_date + 7"""
    ) if soon else []
    owners = q("SELECT DISTINCT owner_id AS id FROM businesses WHERE destination_id = %(d)s AND status = 'verified'") if biz else []
    return {"now": there, "soon": [u for u in coming if u not in set(there)], "biz": owners}


def _dest(conn: Connection, slug: str) -> dict:
    d = conn.execute("SELECT id, name FROM destinations WHERE slug = %s AND status <> 'draft'", (slug,)).fetchone()
    if d is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    return d


@router.get("/alerts/reach", response_model=AlertReach)
def alert_reach(_: AdminUser, conn: Conn, slug: str) -> dict:
    p = _alert_people(conn, _dest(conn, slug)["id"], True, True, True)
    return {k: len(v) for k, v in p.items()}


ALERT_COLS = """a.id, d.name AS destination, a.kind, a.body, a.reach, a.created_at, u.full_name AS sent_by,
  CASE WHEN a.reach > 0 THEN round(100.0 * (SELECT count(*) FROM notification_reads r WHERE r.key = 'alert:' || a.id) / a.reach)::int END AS read_pct
  FROM travel_alerts a JOIN destinations d ON d.id = a.destination_id LEFT JOIN users u ON u.id = a.sent_by"""


@router.get("/alerts", response_model=list[AlertOut])
def alerts(_: AdminUser, conn: Conn) -> list[dict]:
    return conn.execute(f"SELECT {ALERT_COLS} ORDER BY a.created_at DESC LIMIT 20").fetchall()


@router.post("/alerts", response_model=AlertOut, status_code=status.HTTP_201_CREATED)
def send_alert(body: AlertIn, admin: AdminUser, conn: Conn) -> dict:
    if not (body.to_now or body.to_soon or body.to_biz):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "no_one", "Choose who gets the alert.")
    d = _dest(conn, body.destination_slug)
    p = _alert_people(conn, d["id"], body.to_now, body.to_soon, body.to_biz)
    travellers = list(dict.fromkeys(p["now"] + p["soon"]))
    reach = len(travellers) + len(p["biz"])
    a = conn.execute(
        """INSERT INTO travel_alerts (destination_id, kind, body, to_now, to_soon, to_biz, reach, sent_by)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        (d["id"], body.kind, body.body, body.to_now, body.to_soon, body.to_biz, reach, admin["id"]),
    ).fetchone()
    for uid in travellers + p["biz"]:
        conn.execute("INSERT INTO travel_alert_people (alert_id, user_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", (a["id"], uid))
    title = {"safety": "Safety alert", "weather": "Weather", "info": "Good to know"}[body.kind]
    for o in conn.execute("SELECT email, full_name FROM users WHERE id = ANY(%s::uuid[])", (p["biz"],)).fetchall():
        send_notice(o["email"], o["full_name"], f"Romoa · {title} for {d['name']}", body.body)
    _log(conn, admin, f"Sent a {title.lower()} to {reach} people in {d['name']}")
    return conn.execute(f"SELECT {ALERT_COLS} WHERE a.id = %s", (a["id"],)).fetchone()


# ---------- analytics ----------
@router.get("/analytics", response_model=AdminAnalytics)
def analytics(_: AdminUser, conn: Conn, days: int = 30) -> dict:
    # A plain number: from a web address it arrives as text ("30"), which a fixed list of numbers would refuse.
    if days not in (7, 30, 90):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_range", "Choose 7, 30 or 90 days.")
    since = date.today() - timedelta(days=days - 1)
    h = conn.execute(
        f"""SELECT (SELECT count(*) FROM users WHERE role = 'traveller')::int AS travellers,
                   (SELECT count(*) FROM users WHERE role = 'traveller' AND created_at::date >= %(s)s)::int AS new_travellers,
                   (SELECT count(*) FROM businesses WHERE status = 'verified')::int AS places,
                   (SELECT count(*) FROM businesses WHERE verified_at::date >= %(s)s)::int AS new_places,
                   (SELECT count(*) FROM bookings bk WHERE {PAID} AND bk.created_at::date >= %(s)s)::int AS bookings,
                   (SELECT count(*) FROM bookings bk WHERE {PAID} AND bk.created_at::date >= %(s)s::date - %(n)s::int
                      AND bk.created_at::date < %(s)s)::int AS bookings_prev""",
        {"s": since, "n": days},
    ).fetchone()
    step = "1 day" if days <= 30 else "7 days"
    signups = conn.execute(
        f"""SELECT to_char(s, 'DD Mon') AS label,
                   (SELECT count(*) FROM users WHERE role = 'traveller' AND created_at::date >= s::date AND created_at::date < (s + interval '{step}')::date)::int AS travellers,
                   (SELECT count(*) FROM users WHERE role = 'business' AND created_at::date >= s::date AND created_at::date < (s + interval '{step}')::date)::int AS businesses
            FROM generate_series(%s::date, current_date, interval '{step}') s ORDER BY s""",
        (since,),
    ).fetchall()
    f = conn.execute(
        f"""SELECT count(*)::int AS joined,
                   count(*) FILTER (WHERE EXISTS (SELECT 1 FROM trips t WHERE t.user_id = u.id))::int AS planned,
                   count(*) FILTER (WHERE EXISTS (SELECT 1 FROM bookings bk WHERE bk.traveller_id = u.id AND {PAID}))::int AS booked,
                   count(*) FILTER (WHERE (SELECT count(*) FROM bookings bk WHERE bk.traveller_id = u.id AND {PAID}) >= 2)::int AS again
            FROM users u WHERE u.role = 'traveller' AND u.created_at::date >= %s""",
        (since,),
    ).fetchone()
    needs = conn.execute(
        """SELECT n AS label, count(*)::int AS n FROM users, unnest(needs) n WHERE role = 'traveller' GROUP BY n ORDER BY n DESC, label LIMIT 8"""
    ).fetchall()
    with_needs = conn.execute("SELECT count(*)::int AS n FROM users WHERE role = 'traveller' AND cardinality(needs) > 0").fetchone()["n"]
    dests = conn.execute(
        f"""SELECT d.name AS label, count(*)::int AS n FROM bookings bk JOIN businesses b ON b.id = bk.business_id
            JOIN destinations d ON d.id = b.destination_id WHERE {PAID} AND bk.created_at::date >= %s
            GROUP BY d.name ORDER BY n DESC LIMIT 6""",
        (since,),
    ).fetchall()
    saved = conn.execute(
        """SELECT d.name AS label, ((SELECT count(*) FROM saved_destinations s WHERE s.destination_id = d.id)
                                    + (SELECT count(*) FROM destination_follows s WHERE s.destination_id = d.id))::int AS n
           FROM destinations d WHERE d.status <> 'draft' ORDER BY n DESC, d.name LIMIT 6"""
    ).fetchall()
    r = conn.execute(
        f"""SELECT (SELECT count(*) FROM (SELECT bk.traveller_id FROM bookings bk WHERE {PAID} GROUP BY 1 HAVING count(*) >= 2) x)::int AS again,
                   (SELECT count(DISTINCT bk.traveller_id) FROM bookings bk WHERE {PAID})::int AS any,
                   (SELECT count(*) FROM bookings bk WHERE {PAID} AND bk.created_at::date >= %(s)s AND bk.status IN ('cancelled', 'refunded'))::int AS cancelled""",
        {"s": since},
    ).fetchone()

    def pct(a: int, b: int) -> str:
        return "" if not b else f"{'+' if a >= b else ''}{round((a - b) / b * 100)}% vs before"

    return {
        "heads": [
            {"label": "Travellers", "value": f"{h['travellers']:,}", "note": f"+{h['new_travellers']} new"},
            {"label": "Live places", "value": f"{h['places']:,}", "note": f"+{h['new_places']} new"},
            {"label": "Bookings", "value": f"{h['bookings']:,}", "note": pct(h["bookings"], h["bookings_prev"]) or "in this period"},
        ],
        "signups": signups,
        "funnel": [{"label": "Signed up", "n": f["joined"]}, {"label": "Planned a trip", "n": f["planned"]},
                   {"label": "Booked", "n": f["booked"]}, {"label": "Booked again", "n": f["again"]}],
        "needs": needs,
        "travellers_with_needs": with_needs,
        "destinations": dests,
        "saved": saved,
        "repeat_pct": round(r["again"] / r["any"] * 100) if r["any"] else None,
        "cancel_pct": round(r["cancelled"] / h["bookings"] * 100) if h["bookings"] else None,
    }


# ---------- the admin's day ----------
@router.get("/today", response_model=AdminToday)
def today(admin: AdminUser, conn: Conn) -> dict:
    rows = _held(conn)
    clear = [r for r in rows if not r["disputed"]]
    holding = sum(r["kept"] for r in rows)
    to_places = sum(r["payout_cents"] for r in clear)
    top = conn.execute(
        f"""{DISPUTE_ROW.replace('SELECT dp.id,', 'SELECT dp.guest_text, dp.id,')} WHERE dp.status IN ('open', 'answered')
            ORDER BY dp.status = 'answered' DESC, dp.created_at LIMIT 1"""
    ).fetchone()
    c = conn.execute(
        """SELECT (SELECT count(*) FROM disputes WHERE status IN ('open', 'answered'))::int AS disputes,
                  (SELECT COALESCE(sum(romoa_usd_cents(k.total_cents - k.refund_cents, k.currency)), 0)
                   FROM disputes d JOIN bookings k ON k.id = d.booking_id WHERE d.status IN ('open', 'answered'))::bigint AS held,
                  (SELECT count(*) FROM guest_reports WHERE outcome IS NULL)::int AS reports,
                  (SELECT floor(extract(epoch FROM now() - max(created_at)) / 3600)::int FROM guest_reports WHERE outcome IS NULL) AS report_hours,
                  (SELECT count(*) FROM businesses WHERE status = 'pending_review')::int AS waiting,
                  (SELECT floor(extract(epoch FROM now() - min(submitted_at)) / 3600)::int FROM businesses WHERE status = 'pending_review') AS oldest,
                  (SELECT count(*) FROM help_tickets WHERE status = 'open')::int AS help_open,
                  (SELECT round(avg(extract(epoch FROM first_reply_at - created_at) / 60))::int FROM help_tickets
                   WHERE first_reply_at > now() - interval '30 days') AS first_reply,
                  (SELECT count(*) FROM users WHERE role = 'traveller')::int AS travellers,
                  (SELECT count(*) FROM destinations WHERE status <> 'draft')::int AS destinations,
                  (SELECT count(*) FROM destinations WHERE status = 'draft')::int AS drafts,
                  (SELECT count(*) FROM users WHERE role <> 'admin' AND (suspended_at IS NOT NULL OR warned_at IS NOT NULL))::int AS flagged,
                  (SELECT d.name || ' · ' || to_char(a.created_at, 'DD Mon') FROM travel_alerts a JOIN destinations d ON d.id = a.destination_id
                   ORDER BY a.created_at DESC LIMIT 1) AS last_alert"""
    ).fetchone()
    hl = [r for r in _health_rows(conn) if r["status"] == "verified"]
    return {
        "holding_cents": holding,
        "holding_count": len(rows),
        "payday": _payday(date.today()),
        "fee_cents": sum(r["fee_cents"] for r in clear),
        "on_hold_cents": sum(r["kept"] for r in rows if r["disputed"]),
        "to_places_pct": round(to_places / holding * 100) if holding else 0,
        "disputes": c["disputes"],
        "disputes_held_cents": c["held"],
        "top_dispute": {
            "id": top["id"], "title": f"{top['guest'].split(' ')[0]} vs {top['place']}",
            "quote": top["guest_text"] if len(top["guest_text"]) <= 90 else top["guest_text"][:87].rstrip() + "…",
            "both_answered": top["status"] == "answered",
        } if top else None,
        "reports": c["reports"],
        "report_age": _hours_label(c["report_hours"]),
        "waiting": c["waiting"],
        "oldest_wait_hours": c["oldest"],
        "help_open": c["help_open"],
        "first_reply_minutes": c["first_reply"],
        "travellers": c["travellers"],
        "destinations": c["destinations"],
        "drafts": c["drafts"],
        "flagged": c["flagged"],
        "last_alert": c["last_alert"],
        "health_average": round(sum(r["score"] for r in hl) / len(hl)) if hl else None,
        "health_low": [{"id": r["id"], "name": r["name"], "score": r["score"]} for r in sorted(hl, key=lambda r: r["score"])[:3]],
    }

