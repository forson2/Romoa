"""Admins make and edit destinations: details, photos, things to do, then show them as coming soon or open them.

Key facts (weather, plugs, entry...) are kept in destinations.know and prices in destinations.local_info, the
same places the traveller app already reads, so a destination made here shows everywhere without more work.
"""

from __future__ import annotations

import re
import unicodedata

from fastapi import APIRouter, Response, status
from psycopg import Connection
from psycopg.types.json import Jsonb

from ..deps import AdminUser, Conn, api_error
from ..schemas import (
    AdminDestDetail,
    AdminDestIn,
    AdminDestPhotoIn,
    AdminDestRow,
    AdminOrderIn,
    AdminPhotoEditIn,
    AdminPublishIn,
)
from .admin import _log
from .business import _save_upload

router = APIRouter(prefix="/admin/destinations", tags=["admin"])

# Editor field → label shown to travellers under Key facts.
KNOW = {
    "weather": "Weather",
    "pay_with": "Pay with",
    "language": "Language",
    "hello": "Say hello",
    "plugs": "Plugs",
    "getting_there": "Getting there",
    "entry": "Entry",
}
MONEY_NAMES = {
    "KES": "Kenyan shilling", "TZS": "Tanzanian shilling", "UGX": "Ugandan shilling", "RWF": "Rwandan franc",
    "ETB": "Ethiopian birr", "ZAR": "South African rand", "MAD": "Moroccan dirham", "EGP": "Egyptian pound",
    "NGN": "Nigerian naira", "GHS": "Ghanaian cedi", "AED": "UAE dirham", "JPY": "Japanese yen", "EUR": "Euro",
    "GBP": "British pound", "USD": "US dollar", "TRY": "Turkish lira", "THB": "Thai baht", "IDR": "Indonesian rupiah",
    "MYR": "Malaysian ringgit", "INR": "Indian rupee", "MUR": "Mauritian rupee", "SCR": "Seychelles rupee",
    "GEL": "Georgian lari", "ALL": "Albanian lek", "ISK": "Icelandic króna", "VND": "Vietnamese dong", "BRL": "Brazilian real",
    "ARS": "Argentine peso", "MXN": "Mexican peso", "PEN": "Peruvian sol", "CAD": "Canadian dollar", "AUD": "Australian dollar",
    "CHF": "Swiss franc", "CNY": "Chinese yuan", "KRW": "South Korean won", "SGD": "Singapore dollar", "PHP": "Philippine peso",
    "XOF": "West African CFA franc", "XAF": "Central African CFA franc", "BWP": "Botswana pula", "NAD": "Namibian dollar",
    "ZMW": "Zambian kwacha", "LKR": "Sri Lankan rupee", "NPR": "Nepalese rupee", "JOD": "Jordanian dinar", "OMR": "Omani rial",
    "QAR": "Qatari riyal", "SAR": "Saudi riyal", "NZD": "New Zealand dollar", "COP": "Colombian peso", "CLP": "Chilean peso",
}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MIN_PHOTOS = 5


def best_months(months: list[int]) -> str:
    """[12, 1, 2, 3, 7, 8] → "Dec–Mar, Jul–Aug"."""
    if not months:
        return ""
    on = sorted(set(months))
    if len(on) == 12:
        return "All year"
    # Start each run at a month whose previous month is off, so runs can wrap from December into January.
    runs, seen = [], set()
    for m in on:
        if m in seen or ((m - 2) % 12 + 1) in on:
            continue
        run = [m]
        while (run[-1] % 12 + 1) in on and len(run) < 12:
            run.append(run[-1] % 12 + 1)
        seen.update(run)
        runs.append(run)
    runs.sort(key=lambda r: (1 not in r, r[0]))  # the season that runs over New Year first
    text = ", ".join(MONTHS[r[0] - 1] if len(r) == 1 else f"{MONTHS[r[0] - 1]}–{MONTHS[r[-1] - 1]}" for r in runs)
    return text if len(text) <= 40 else text[:39] + "…"


def parse_months(text: str) -> list[int]:
    """The other way round, for destinations made before months were stored: "Dec–Mar, Jul–Aug" → [12, 1, 2, 3, 7, 8]."""
    if text.strip().lower() == "all year":
        return list(range(1, 13))
    out: list[int] = []
    for part in re.split(r"[,;]", text):
        names = [MONTHS.index(w[:3].title()) + 1 for w in re.split(r"\s*[–-]\s*", part.strip()) if w[:3].title() in MONTHS]
        if len(names) == 1:
            out.append(names[0])
        elif len(names) >= 2:
            m = names[0]
            while True:
                out.append(m)
                if m == names[-1] or len(out) > 12:
                    break
                m = m % 12 + 1
    return list(dict.fromkeys(out))


def _slug(conn: Connection, name: str) -> str:
    base = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:40] or "destination"
    slug, n = base, 2
    while conn.execute("SELECT 1 FROM destinations WHERE slug = %s", (slug,)).fetchone():
        slug, n = f"{base}-{n}", n + 1
    return slug


def _row(conn: Connection, slug: str) -> dict:
    d = conn.execute("SELECT * FROM destinations WHERE slug = %s", (slug,)).fetchone()
    if d is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "destination_not_found", "Destination not found.")
    return d


def _checks(d: dict, photos: int, spots: int) -> list[dict]:
    rows = sum(len(g.get("rows", [])) for g in d["prices"])
    return [
        {"key": "basics", "label": "Name, country and a good description", "step": 1,
         "done": bool(d["name"] and d["country"] and len(d["tagline"]) >= 20 and len(d["summary"]) >= 80 and d["interests"])},
        {"key": "pin", "label": "Place on the map", "step": 1, "done": d["lat"] is not None},
        {"key": "photos", "label": f"{MIN_PHOTOS} or more photos with a cover", "step": 2, "done": photos >= MIN_PHOTOS},
        {"key": "details", "label": "Best months, money and 3 local prices", "step": 3,
         "done": bool(d["months"] and d["currency"] and rows >= 3)},
        {"key": "emergency", "label": "Emergency numbers", "step": 3, "done": any(e["number"].strip() for e in d["emergency"])},
        {"key": "spots", "label": "3 or more things to do or photo spots", "step": 4, "done": spots >= 3},
        {"key": "opens", "label": "Opening date", "step": 1, "done": d["opens_on"] is not None, "optional": True},
    ]


def _detail(conn: Connection, slug: str) -> dict:
    d = _row(conn, slug)
    know = {k["label"]: k["value"] for k in d["know"]}
    info = d["local_info"] or {}
    rate = info.get("usd_rate")
    out = {
        "slug": d["slug"], "name": d["name"], "country": d["country"], "region": d["region"], "status": d["status"],
        "opens_on": d["opens_on"], "tagline": d["tagline"], "summary": d["summary"], "interests": d["interests"],
        "good_for": d["good_for"], "months": list(d["months"]) or parse_months(d["best_months"]), "lat": d["lat"], "lng": d["lng"], "safety": d["safety"],
        "avoid_months": list(d["avoid_months"] or []), "day_cost": d["day_cost"] or None, "tags": list(d["tags"] or []),
        **{field: know.get(label, "") for field, label in KNOW.items()},
        "currency": info.get("currency", ""),
        "per_usd": round(1 / rate, 2) if rate else None,
        "prices": info.get("prices", []),
        "emergency": d["emergency"],
        "shown_at": d["shown_at"], "live_at": d["live_at"], "announced_at": d["announced_at"],
    }
    out["spots"] = conn.execute(
        "SELECT id, kind, tag, name, note, best_time, photo_url, lat, lng FROM places WHERE destination_id = %s AND kind IN ('todo', 'photo') ORDER BY kind DESC, id", (d["id"],)
    ).fetchall()
    out["photos"] = conn.execute(
        "SELECT id, url, caption, credit, position FROM destination_photos WHERE destination_id = %s ORDER BY position, id", (d["id"],)
    ).fetchall()
    c = conn.execute(
        """SELECT (SELECT count(*) FROM businesses WHERE destination_id = %(d)s AND status = 'verified')::int AS places,
                  (SELECT count(*) FROM destination_follows WHERE destination_id = %(d)s)::int AS followers,
                  (SELECT count(*) FROM users WHERE role = 'traveller'
                    AND (interests && %(i)s::text[] OR cardinality(interests) = 0))::int AS interested""",
        {"d": d["id"], "i": d["interests"]},
    ).fetchone()
    out.update(c)
    out["checks"] = _checks(out, len(out["photos"]), len(out["spots"]))
    return out


@router.get("", response_model=list[AdminDestRow])
def list_destinations(_: AdminUser, conn: Conn) -> list[dict]:
    return conn.execute(
        """SELECT d.slug, d.name, d.country, d.status, d.opens_on,
                  (SELECT p.url FROM destination_photos p WHERE p.destination_id = d.id ORDER BY p.position, p.id LIMIT 1) AS cover_url,
                  (SELECT count(*) FROM businesses b WHERE b.destination_id = d.id AND b.status = 'verified')::int AS places,
                  (SELECT count(*) FROM destination_photos p WHERE p.destination_id = d.id)::int AS photo_count,
                  (SELECT count(*) FROM destination_follows f WHERE f.destination_id = d.id)::int AS followers
           FROM destinations d ORDER BY d.status = 'live' DESC, d.status = 'soon' DESC, d.name"""
    ).fetchall()


@router.get("/{slug}", response_model=AdminDestDetail)
def get_destination(slug: str, _: AdminUser, conn: Conn) -> dict:
    return _detail(conn, slug)


def _save(conn: Connection, dest_id: int, body: AdminDestIn, old: dict | None) -> None:
    old_know = [k for k in (old["know"] if old else []) if k["label"] not in KNOW.values()]
    money = old_know and next((k for k in old_know if k["label"] == "Currency"), None)
    rest = [k for k in old_know if k["label"] != "Currency"]
    know = []
    if body.weather:
        know.append({"label": "Weather", "value": body.weather})
    if body.currency:
        name = MONEY_NAMES.get(body.currency) or (money["value"] if money else body.currency)
        know.append({"label": "Currency", "value": name})
    know += [{"label": KNOW[f], "value": getattr(body, f)} for f in ("pay_with", "language", "hello", "plugs", "getting_there", "entry") if getattr(body, f)]
    know += rest
    info = dict(old["local_info"] or {}) if old else {}
    if body.currency:
        info["currency"] = body.currency
    old_rate = info.get("usd_rate")
    # Keep the stored rate when the shown (rounded) number didn't change, so saving doesn't drift it.
    if body.per_usd and not (old_rate and abs(round(1 / old_rate, 2) - body.per_usd) < 0.005):
        info["usd_rate"] = round(1 / body.per_usd, 8)
    info["prices"] = [g.model_dump() for g in body.prices]
    if old and old["status"] != "draft" and body.lat is None:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "needs_pin", "A destination travellers can see needs its place on the map.")
    conn.execute(
        """UPDATE destinations SET name = %(name)s, country = %(country)s, region = %(region)s, opens_on = %(opens_on)s,
             tagline = %(tagline)s, summary = %(summary)s, interests = %(interests)s, good_for = %(good_for)s,
             months = %(months)s::smallint[], best_months = %(best)s, lat = %(lat)s, lng = %(lng)s, safety = %(safety)s,
             know = %(know)s, local_info = %(info)s, emergency = %(emergency)s, updated_at = now(),
             avoid_months = %(avoid)s::smallint[], day_cost = %(day_cost)s,
             tags = COALESCE(%(tags)s::text[], tags),
             city = CASE WHEN city = '' OR city = %(old_name)s THEN %(name)s ELSE city END
           WHERE id = %(id)s""",
        {
            **body.model_dump(include={"name", "country", "region", "opens_on", "tagline", "summary", "interests", "good_for", "months",
                                       "lat", "lng", "safety"}),
            "best": best_months(body.months), "know": Jsonb(know), "info": Jsonb(info),
            "avoid": body.avoid_months, "tags": body.tags, "day_cost": Jsonb(body.day_cost.model_dump() if body.day_cost else {}),
            "emergency": Jsonb([e.model_dump() for e in body.emergency if e.label.strip()]),
            "old_name": old["name"] if old else "", "id": dest_id,
        },
    )
    # Things to do and photo spots. A spot with its own pin goes there; otherwise it starts at the destination's pin
    # (and keeps the pin it already has).
    keep = [s.id for s in body.spots if s.id]
    conn.execute("DELETE FROM places WHERE destination_id = %s AND kind IN ('todo', 'photo') AND NOT (id = ANY(%s::int[]))", (dest_id, keep))
    for s in body.spots:
        if s.id:
            conn.execute(
                """UPDATE places SET kind = %s, tag = %s, name = %s, note = %s, best_time = %s,
                          photo_credit = CASE WHEN photo_url = %s THEN photo_credit ELSE '' END, photo_url = %s,
                          lat = COALESCE(%s, lat), lng = COALESCE(%s, lng)
                   WHERE id = %s AND destination_id = %s AND kind IN ('todo', 'photo')""",
                (s.kind, s.tag, s.name, s.note, s.best_time, s.photo_url, s.photo_url, s.lat, s.lng, s.id, dest_id),
            )
        elif s.lat is not None or body.lat is not None:
            conn.execute(
                """INSERT INTO places (destination_id, kind, tag, name, note, best_time, photo_url, lat, lng)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (destination_id, name) DO UPDATE SET kind = EXCLUDED.kind, tag = EXCLUDED.tag, note = EXCLUDED.note,
                     best_time = EXCLUDED.best_time, photo_url = EXCLUDED.photo_url, lat = EXCLUDED.lat, lng = EXCLUDED.lng""",
                (dest_id, s.kind, s.tag, s.name, s.note, s.best_time, s.photo_url,
                 s.lat if s.lat is not None else body.lat, s.lng if s.lng is not None else body.lng),
            )
        else:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "needs_pin", "Add the place on the map before adding spots.")


@router.post("", response_model=AdminDestDetail, status_code=status.HTTP_201_CREATED)
def create_destination(body: AdminDestIn, admin: AdminUser, conn: Conn) -> dict:
    slug = _slug(conn, body.name)
    d = conn.execute(
        "INSERT INTO destinations (slug, name, country, city, status) VALUES (%s, %s, %s, %s, 'draft') RETURNING id",
        (slug, body.name, body.country, body.name),
    ).fetchone()
    _save(conn, d["id"], body, None)
    _log(conn, admin, f"Started a new destination: {body.name}")
    return _detail(conn, slug)


@router.put("/{slug}", response_model=AdminDestDetail)
def update_destination(slug: str, body: AdminDestIn, admin: AdminUser, conn: Conn) -> dict:
    old = _row(conn, slug)
    _save(conn, old["id"], body, old)
    _log(conn, admin, f"Edited {body.name}")
    return _detail(conn, slug)


@router.delete("/{slug}", status_code=status.HTTP_204_NO_CONTENT)
def delete_destination(slug: str, admin: AdminUser, conn: Conn) -> Response:
    d = _row(conn, slug)
    if d["status"] != "draft":
        raise api_error(status.HTTP_409_CONFLICT, "invalid_state", "Only drafts can be deleted. Travellers can already see this one.")
    conn.execute("DELETE FROM destinations WHERE id = %s", (d["id"],))
    _log(conn, admin, f"Deleted the draft {d['name']}")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{slug}/publish", response_model=AdminDestDetail)
def publish(slug: str, body: AdminPublishIn, admin: AdminUser, conn: Conn) -> dict:
    d = _detail(conn, slug)
    if body.status != "draft":
        missing = [c["label"] for c in d["checks"] if not c["done"] and not c.get("optional")]
        if missing:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "not_ready", "Still to do: " + "; ".join(missing) + ".")
    if body.status == "draft" and d["status"] == "live" and conn.execute(
        "SELECT 1 FROM trips t JOIN destinations x ON x.id = t.destination_id WHERE x.slug = %s LIMIT 1", (slug,)
    ).fetchone():
        raise api_error(status.HTTP_409_CONFLICT, "invalid_state", "Travellers already have trips here, so it can't go back to a draft.")
    conn.execute(
        """UPDATE destinations SET status = %(s)s,
             shown_at = CASE WHEN %(s)s <> 'draft' THEN COALESCE(shown_at, now()) ELSE shown_at END,
             live_at = CASE WHEN %(s)s = 'live' THEN COALESCE(live_at, now()) ELSE live_at END,
             announced_at = CASE WHEN %(n)s AND %(s)s <> 'draft' THEN now() ELSE announced_at END, updated_at = now()
           WHERE slug = %(slug)s""",
        {"s": body.status, "n": body.notify, "slug": slug},
    )
    word = {"draft": "back to a draft", "soon": "coming soon", "live": "live"}[body.status]
    _log(conn, admin, f"Made {d['name']} {word}" + (f" and told {d['interested']} travellers" if body.notify and body.status != "draft" else ""))
    return _detail(conn, slug)


# ---------- photos ----------
def _photo_dest(conn: Connection, slug: str) -> int:
    return _row(conn, slug)["id"]


@router.post("/{slug}/photos", response_model=AdminDestDetail, status_code=status.HTTP_201_CREATED)
def add_photo(slug: str, body: AdminDestPhotoIn, admin: AdminUser, conn: Conn) -> dict:
    dest_id = _photo_dest(conn, slug)
    n = conn.execute(
        "SELECT count(*)::int AS n, COALESCE(max(position), -1) AS last FROM destination_photos WHERE destination_id = %s", (dest_id,)
    ).fetchone()
    if n["n"] >= 12:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "too_many_photos", "A destination can have up to 12 photos.")
    name = _save_upload(body)
    conn.execute(
        "INSERT INTO destination_photos (destination_id, url, caption, credit, position) VALUES (%s, %s, %s, %s, %s)",
        (dest_id, f"/media/{name}", body.caption, body.credit, n["last"] + 1),
    )
    return _detail(conn, slug)


@router.patch("/{slug}/photos/{photo_id}", response_model=AdminDestDetail)
def edit_photo(slug: str, photo_id: int, body: AdminPhotoEditIn, _: AdminUser, conn: Conn) -> dict:
    dest_id = _photo_dest(conn, slug)
    conn.execute(
        "UPDATE destination_photos SET caption = %s, credit = %s WHERE id = %s AND destination_id = %s",
        (body.caption, body.credit, photo_id, dest_id),
    )
    return _detail(conn, slug)


@router.delete("/{slug}/photos/{photo_id}", response_model=AdminDestDetail)
def delete_photo(slug: str, photo_id: int, _: AdminUser, conn: Conn) -> dict:
    dest_id = _photo_dest(conn, slug)
    d = _row(conn, slug)
    left = conn.execute("SELECT count(*)::int AS n FROM destination_photos WHERE destination_id = %s", (dest_id,)).fetchone()["n"]
    if d["status"] != "draft" and left <= MIN_PHOTOS:
        raise api_error(
            status.HTTP_409_CONFLICT, "too_few_photos", f"Travellers can see this destination, so it needs at least {MIN_PHOTOS} photos. Add one first."
        )
    conn.execute("DELETE FROM destination_photos WHERE id = %s AND destination_id = %s", (photo_id, dest_id))
    return _detail(conn, slug)


@router.put("/{slug}/photos", response_model=AdminDestDetail)
def order_photos(slug: str, body: AdminOrderIn, _: AdminUser, conn: Conn) -> dict:
    """Set the order of the photos. The first one is the cover."""
    dest_id = _photo_dest(conn, slug)
    for i, pid in enumerate(body.ids):
        conn.execute("UPDATE destination_photos SET position = %s WHERE id = %s AND destination_id = %s", (i, pid, dest_id))
    return _detail(conn, slug)
