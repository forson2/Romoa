"""Local tips for every world destination, and the place's current UTC offset.

    python -m app.local_tips            # fill tips where a destination has few or none (keeps admin edits)
    python -m app.local_tips --replace  # overwrite tips for the destinations listed here

Tips live in destinations.local_info (essentials, customs, hours, tz). Plugs, emergency numbers, paying and entry
come from the destination's own facts, so they are added here as cards too and stay in step.
"""

from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone

from .local_tips_a import TIPS_A
from .local_tips_b import TIPS_B

TIPS: dict[str, dict] = {**TIPS_A, **TIPS_B}

# A destination with fewer essentials than this still has the old sample tips and gets the full set.
FEW = 6


def _last_weekday(year: int, month: int, weekday: int) -> datetime:
    """The last given weekday (Mon=0) of a month, at 00:00 UTC."""
    d = datetime(year, month + 1, 1, tzinfo=timezone.utc) - timedelta(days=1) if month < 12 else datetime(year, 12, 31, tzinfo=timezone.utc)
    return d - timedelta(days=(d.weekday() - weekday) % 7)


def utc_offset(tz: str | None, standard: float, dst: str | None = None, now: datetime | None = None) -> float:
    """Hours from UTC right now. Uses the system time zone data when present (not always on Windows), else known rules."""
    now = now or datetime.now(timezone.utc)
    if tz:
        try:
            from zoneinfo import ZoneInfo

            off = now.astimezone(ZoneInfo(tz)).utcoffset()
            if off is not None:
                return off.total_seconds() / 3600
        except Exception:
            pass
    if dst == "eu":  # last Sunday of March 01:00 UTC to last Sunday of October 01:00 UTC
        start = _last_weekday(now.year, 3, 6) + timedelta(hours=1)
        end = _last_weekday(now.year, 10, 6) + timedelta(hours=1)
        return standard + (1 if start <= now < end else 0)
    if tz == "Africa/Cairo":  # Egypt: last Friday of April to last Thursday of October
        start = _last_weekday(now.year, 4, 4)
        end = _last_weekday(now.year, 10, 3) + timedelta(days=1)
        return standard + (1 if start <= now < end else 0)
    return standard


def _fixed_cards(d: dict) -> list[dict]:
    """Cards built from the destination's own facts."""
    cards = []
    if d.get("entry"):
        cards.append({"icon": "🛂", "tag": "", "title": "Visa & entry", "body": d["entry"]})
    if d.get("pay_with"):
        cards.append({"icon": "💳", "tag": "", "title": "Paying", "body": d["pay_with"]})
    if d.get("plugs"):
        cards.append({"icon": "🔌", "tag": "", "title": "Plugs & power", "body": d["plugs"]})
    if d.get("emergency"):
        nums = " · ".join(f"{e['label']}: {e['number']}" for e in d["emergency"] if e.get("number"))
        if nums:
            cards.append({"icon": "🆘", "tag": "", "title": "Emergency", "body": nums})
    if d.get("getting_there"):
        cards.append({"icon": "✈️", "tag": "", "title": "Getting there", "body": d["getting_there"]})
    return cards


def tips_for(d: dict) -> dict | None:
    """local_info keys for one destination from world_destinations, or None if we have no tips for it."""
    t = TIPS.get(d["name"])
    if t is None:
        return None
    essentials = [{"icon": i, "tag": "", "title": title, "body": body} for i, title, body in t["essentials"]]
    customs = [{"icon": "", "tag": tag, "title": title, "body": body} for tag, title, body in t["customs"]]
    return {
        "essentials": essentials + _fixed_cards(d),
        "customs": customs,
        "hours": [{"what": w, "when": h} for w, h in t["hours"]],
        "tz": t["tz"],
        "dst": t.get("dst"),
        "utc_offset": t["utc"],
    }


def fill(conn, replace: bool = False) -> int:
    """Write tips into destinations.local_info. Returns how many destinations changed."""
    from psycopg.types.json import Jsonb

    from .world_destinations import DESTINATIONS

    n = 0
    for d in DESTINATIONS:
        new = tips_for(d)
        if new is None:
            continue
        row = conn.execute("SELECT id, local_info FROM destinations WHERE lower(name) = lower(%s)", (d["name"],)).fetchone()
        if row is None:
            continue
        info = dict(row["local_info"] or {})
        if not replace and len(info.get("essentials") or []) >= FEW:
            # Admin or an earlier run already wrote a full set; only add the time zone if it's missing.
            if info.get("tz"):
                continue
            info.update({k: new[k] for k in ("tz", "dst", "utc_offset")})
        else:
            info.update(new)
        conn.execute("UPDATE destinations SET local_info = %s, updated_at = now() WHERE id = %s", (Jsonb(info), row["id"]))
        n += 1
    return n


def main() -> None:
    import psycopg
    from psycopg.rows import dict_row

    from .config import get_settings

    replace = "--replace" in sys.argv
    with psycopg.connect(get_settings().database_url, row_factory=dict_row) as conn:
        n = fill(conn, replace)
        conn.commit()
    total = sum(len(t["essentials"]) + len(t["customs"]) + len(t["hours"]) for t in TIPS.values())
    print(f"Local tips: {n} destinations updated ({len(TIPS)} destinations, {total} tips in all).")


if __name__ == "__main__":
    main()
