"""Add Romoa's ready-made destinations, with open-licence photos from Wikimedia Commons.

    python -m app.add_destinations                 # show what would be added (changes nothing)
    python -m app.add_destinations --yes           # add them, download photos, and open the ready ones
    python -m app.add_destinations --yes --no-photos
    python -m app.add_destinations --yes --only zanzibar,kyoto
    python -m app.add_destinations --yes --status soon   # add as "coming soon" instead of live
    python -m app.add_destinations --yes --photos-only   # fill in photos for ones added earlier without them
    python -m app.add_destinations --yes --refresh-photos   # swap in the Unsplash/Pexels picks (needs the API keys below)
    python -m app.add_destinations --yes --photos-from "D:\\My photos"   # use another photo folder

Photos: if the folder "Downloads\\Romoa photos" exists (made by get-romoa-photos.ps1), its photos and the credits in
each credits.csv are used, matched by destination and photo spot. Anything not in that folder is looked up on
Wikimedia Commons instead.

A destination that already exists (same name and country) is left alone, unless --photos-only is given and it has
fewer than 5 photos. Photos come only from Wikimedia Commons and only under open licences (CC0, public domain,
CC BY, CC BY-SA); each keeps its author and licence as the credit that the app shows under the photo.
Everything can be edited afterwards in Admin › Destinations.
"""

from __future__ import annotations

import csv
import html
import json
import re
import secrets
import sys
import time
import unicodedata
import urllib.parse
import urllib.error
import urllib.request
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .config import get_settings
from .routers.admin_destinations import MIN_PHOTOS, _detail, _save
from .routers.memories import media_dir
from .schemas import AdminDestIn, AdminSpot
from .photo_picks import PICKS
from .world_destinations import DESTINATIONS, TRENDING

API = "https://commons.wikimedia.org/w/api.php"
UA = "RomoaDestinations/1.0 (travel app; destination photos with credit)"
OK_LICENCE = re.compile(r"^(CC0|Public domain|PD\b|CC BY(-SA)? \d)", re.I)
NOT_A_PHOTO = re.compile(r"\b(map|logo|flag|diagram|plan|coat of arms|stamp|poster|drawing|painting|chart|sign|svg|locator)\b", re.I)
WIDTH = 1600


def slugify(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


# ---------- Wikimedia Commons ----------
_last = [0.0]


def _get(url: str, timeout: int = 30) -> bytes:
    """Fetch politely: at most one request a second, and wait when Wikimedia says "too many requests"."""
    wait = 15
    for attempt in range(5):
        pause = 1.0 - (time.time() - _last[0])
        if pause > 0:
            time.sleep(pause)
        _last[0] = time.time()
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 4:
                raise
            after = e.headers.get("Retry-After", "")
            delay = int(after) if after.isdigit() else wait
            print(f"      … Wikimedia asked to slow down, waiting {delay}s")
            time.sleep(min(delay, 120))
            wait *= 2
    raise RuntimeError("unreachable")


def _search(words: str) -> list[dict]:
    params = {
        "action": "query", "format": "json", "generator": "search", "gsrnamespace": "6", "gsrsearch": words,
        "gsrlimit": "20", "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": str(WIDTH),
        "iiextmetadatafilter": "LicenseShortName|Artist",
    }
    data = json.loads(_get(API + "?" + urllib.parse.urlencode(params)))
    pages = sorted((data.get("query") or {}).get("pages", {}).values(), key=lambda p: p.get("index", 999))
    out = []
    for p in pages:
        info = (p.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata") or {}
        out.append({
            "title": p.get("title", ""), "mime": info.get("mime", ""), "w": info.get("width", 0), "h": info.get("height", 0),
            "thumb": info.get("thumburl") or info.get("url", ""),
            "licence": (meta.get("LicenseShortName") or {}).get("value", ""),
            "artist": (meta.get("Artist") or {}).get("value", ""),
        })
    return out


def _credit(artist_html: str, licence: str) -> str:
    artist = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", artist_html or ""))).strip() or "Unknown"
    tail = f" · {licence.strip()} · Wikimedia Commons"
    room = 80 - len(tail)
    if len(artist) > room:
        artist = artist[: max(room - 1, 8)].rstrip() + "…"
    return (artist + tail)[:80]


def commons_photo(words: str, used: set[str], wide: bool = True) -> tuple[bytes, str] | None:
    """The best open-licence JPEG photo for these words that hasn't been used yet: (bytes, credit)."""
    for query in (f'{words} incategory:"Quality images"', words):
        try:
            found = _search(query)
        except Exception as e:  # network trouble: try the next query
            print(f"      ! search failed for '{words}': {e}")
            found = []
        for f in found:
            if f["title"] in used or f["mime"] != "image/jpeg" or not f["thumb"]:
                continue
            if f["w"] < 1200 or (wide and f["w"] < f["h"] * 1.15):
                continue
            if not OK_LICENCE.match(f["licence"] or "") or NOT_A_PHOTO.search(f["title"]):
                continue
            try:
                raw = _get(f["thumb"], timeout=60)
            except Exception as e:
                print(f"      ! download failed: {e}")
                continue
            if not raw.startswith(b"\xff\xd8\xff") or len(raw) > 8_000_000:
                continue
            used.add(f["title"])
            return raw, _credit(f["artist"], f["licence"])
    return None


def save_media(raw: bytes) -> str:
    name = f"{secrets.token_urlsafe(24)}.jpg"
    (media_dir() / name).write_bytes(raw)
    return f"/media/{name}"


# ---------- downloading the picked photos (Unsplash, Pexels) ----------


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # we want to see where it points
        return None


def _fetch(url: str, redirect: bool = True) -> tuple[bytes, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "image/jpeg,image/*"})
    opener = urllib.request.build_opener() if redirect else urllib.request.build_opener(_NoRedirect)
    try:
        with opener.open(req, timeout=90) as r:
            return r.read(), r.geturl()
    except urllib.error.HTTPError as e:
        if not redirect and e.code in (301, 302, 303, 307, 308) and e.headers.get("Location"):
            return b"", e.headers["Location"]
        raise


def _sized(url: str) -> str:
    """Ask the image server for a 1920-px JPEG instead of the huge original."""
    sep = "&" if "?" in url else "?"
    return f"{url}{sep}w=1920&q=80&fm=jpg&auto=compress&cs=tinysrgb"


def _keys() -> tuple[str, str]:
    import os
    get_settings()  # loads backend/.env
    return os.environ.get("ROMOA_UNSPLASH_KEY", "").strip(), os.environ.get("ROMOA_PEXELS_KEY", "").strip()


def _api_json(url: str, auth: str) -> dict:
    req = urllib.request.Request(url, headers={"Authorization": auth, "Accept-Version": "v1", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def download_pick(page: str) -> bytes:
    """The photo behind an Unsplash or Pexels page, about 1920 px wide, through their official APIs.

    Both sites block downloads by script, so this needs free API keys in backend/.env:
    ROMOA_UNSPLASH_KEY (unsplash.com/developers, the "Access Key") and ROMOA_PEXELS_KEY (pexels.com/api).
    """
    unsplash_key, pexels_key = _keys()
    if "unsplash.com" in page:
        if not unsplash_key:
            raise LookupError("no ROMOA_UNSPLASH_KEY")
        pid = page.rstrip("/").split("/")[-1][-11:]
        info = _api_json(f"https://api.unsplash.com/photos/{pid}", f"Client-ID {unsplash_key}")
        raw, _ = _fetch(_sized(info["urls"]["raw"]))
        try:  # Unsplash asks apps to count each download this way
            _api_json(info["links"]["download_location"], f"Client-ID {unsplash_key}")
        except Exception:
            pass
    else:
        if not pexels_key:
            raise LookupError("no ROMOA_PEXELS_KEY")
        pid = re.search(r"-(\d+)/?$", page).group(1)
        info = _api_json(f"https://api.pexels.com/v1/photos/{pid}", pexels_key)
        raw, _ = _fetch(info["src"]["large2x"])
    if not raw.startswith(b"\xff\xd8\xff"):
        raise RuntimeError("the site did not send a JPEG photo")
    return raw


_told: set[str] = set()


# ---------- photos from a folder on this computer ----------
def _key(s: str) -> str:
    return slugify(re.sub(r"\(stand-in\)", "", s))


def local_photos(folder: Path | None, d: dict) -> tuple[list[tuple[str, str, str]], dict[str, tuple[str, str]]]:
    """Photos for a destination from <folder>/<destination>/ and its credits.csv: (destination photos, photo spot photos)."""
    if folder is None:
        return [], {}
    picks = next((v for k, v in PICKS.items() if slugify(k) == slugify(d["name"])), [])
    sub = next((x for x in folder.iterdir() if x.is_dir() and slugify(x.name) == slugify(d["name"])), None)
    if sub is None:
        sub = folder / next((k for k in PICKS if slugify(k) == slugify(d["name"])), d["name"])
        sub.mkdir(parents=True, exist_ok=True)
    # Download any picked photo that isn't in the folder yet (needs the free API keys; see download_pick).
    for x in picks:
        target = sub / x["file"]
        if target.exists() and target.stat().st_size > 20000:
            continue
        try:
            target.write_bytes(download_pick(x["page"]))
            print(f"      ↓ downloaded {x['file']}")
        except LookupError as e:
            key = str(e).split()[-1]
            if key not in _told:
                _told.add(key)
                site = "Unsplash" if "UNSPLASH" in key else "Pexels"
                print(f"      (skipping {site} photos: add {key} to backend\\.env to download them; see the README)")
        except Exception as e:
            print(f"      ! couldn't download {x['file']}: {e}")
            if target.exists():
                target.unlink()
    if (sub / "credits.csv").exists():
        with open(sub / "credits.csv", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
    else:  # the downloader stopped before writing credits.csv: match the files by name
        picks = next((v for k, v in PICKS.items() if slugify(k) == slugify(d["name"])), [])
        rows = [{"File": x["file"], "Use": x["use"], "Caption": x["caption"], "Credit": x["credit"]} for x in picks]
    jpgs = [x for x in sub.iterdir() if x.suffix.lower() in (".jpg", ".jpeg")]
    found = sum(1 for row in rows if row.get("File") and (sub / row["File"]).exists())
    print(f"      from your folder: {found} of {len(rows)} photos" + ("" if found else f" ({len(jpgs)} .jpg files in {sub.name})"))
    spots = {_key(s[0]): s[0] for s in d["shots"]}
    dest: list[tuple[str, str, str]] = []
    shots: dict[str, tuple[str, str]] = {}
    spare: list[tuple[str, str, str]] = []
    for row in rows:
        file = sub / (row.get("File") or "")
        if not row.get("File") or not file.exists():
            continue
        raw = file.read_bytes()
        if not raw.startswith(b"\xff\xd8\xff") or len(raw) > 8_000_000:
            print(f"      ! skipped {file.name}: not a JPEG photo under 8 MB")
            continue
        use, credit, caption = row.get("Use", ""), (row.get("Credit") or "")[:80], (row.get("Caption") or "")[:120]
        url = save_media(raw)
        if use.startswith("Cover") or use == "Photo":
            (dest.insert(0, (url, caption, credit)) if use.startswith("Cover") else dest.append((url, caption, credit)))
            print(f"      ✓ {caption}{' (cover)' if use.startswith('Cover') else ''}")
        m = re.search(r"Photo spot - (.+)$", use)
        if m and _key(m.group(1)) in spots:
            name = spots[_key(m.group(1))]
            shots[name] = (url, credit)
            print(f"      ✓ photo spot: {name}")
            if not use.startswith("Cover"):
                spare.append((url, caption, credit))
    # Short of photos for the gallery? Photo spot pictures show the place too.
    while len(dest) < 6 and spare:
        dest.append(spare.pop(0))
    return dest, shots


# ---------- adding ----------
def gather_photos(d: dict, used: set[str], want: int = 6) -> list[tuple[str, str, str]]:
    """(url, caption, credit) for a destination, trying its search words in order."""
    got: list[tuple[str, str, str]] = []
    for words, caption in d["photos"]:
        if len(got) >= want:
            break
        hit = commons_photo(words, used)
        if hit:
            got.append((save_media(hit[0]), caption, hit[1]))
            print(f"      ✓ {caption}")
    # Not enough yet: take a second photo from the first search words.
    for words, caption in d["photos"]:
        if len(got) >= MIN_PHOTOS:
            break
        hit = commons_photo(words, used)
        if hit:
            got.append((save_media(hit[0]), caption, hit[1]))
            print(f"      ✓ {caption} (another)")
    return got


def build_body(d: dict, shot_photos: dict[str, tuple[str, str]]) -> AdminDestIn:
    spots: list[AdminSpot] = [AdminSpot(kind="todo", tag=t, name=n, note=x) for t, n, x in d["todo"]]
    for name, tip, best, lat, lng, _words in d["shots"]:
        if name in shot_photos:
            spots.append(AdminSpot(kind="photo", tag="Photo spot", name=name, note=tip, best_time=best,
                                   photo_url=shot_photos[name][0], lat=lat, lng=lng))
        else:  # no photo found: still worth going, as a thing to do with its own pin
            spots.append(AdminSpot(kind="todo", tag="Views", name=name, note=tip, lat=lat, lng=lng))
    fields = {k: v for k, v in d.items() if k in AdminDestIn.model_fields and k != "spots"}
    return AdminDestIn(**fields, spots=spots)


def add_one(conn: psycopg.Connection, d: dict, photos: bool, status: str | None, used: set[str], folder: Path | None = None) -> str:
    slug = slugify(d["name"])
    while conn.execute("SELECT 1 FROM destinations WHERE slug = %s", (slug,)).fetchone():
        slug += "-2"
    print(f"  + {d['name']}, {d['country']}")

    dest_photos: list[tuple[str, str, str]] = []
    shot_photos: dict[str, tuple[str, str]] = {}
    if photos:
        print("    photos:")
        dest_photos, shot_photos = local_photos(folder, d)
        if len(dest_photos) < MIN_PHOTOS:
            dest_photos += gather_photos(d, used, want=6 - len(dest_photos))
        print("    photo spots:")
        for name, _tip, _best, _lat, _lng, words in d["shots"]:
            if name in shot_photos:
                continue
            hit = commons_photo(words, used, wide=False)
            if hit:
                shot_photos[name] = (save_media(hit[0]), hit[1])
                print(f"      ✓ {name}")
            else:
                print(f"      – {name}: no open-licence photo found, added as a viewpoint")

    body = build_body(d, shot_photos)
    with conn.transaction():
        row = conn.execute(
            "INSERT INTO destinations (slug, name, country, city, status) VALUES (%s, %s, %s, %s, 'draft') RETURNING id",
            (slug, body.name, body.country, body.name),
        ).fetchone()
        _save(conn, row["id"], body, None)
        for i, (url, caption, credit) in enumerate(dest_photos):
            conn.execute(
                "INSERT INTO destination_photos (destination_id, url, caption, credit, position) VALUES (%s, %s, %s, %s, %s)",
                (row["id"], url, caption[:120], credit[:80], i),
            )
        for name, (url, credit) in shot_photos.items():
            conn.execute("UPDATE places SET photo_credit = %s WHERE destination_id = %s AND name = %s AND photo_url = %s",
                         (credit[:80], row["id"], name, url))
        return _open(conn, slug, status)


def _open(conn: psycopg.Connection, slug: str, status: str | None) -> str:
    """Make it live (or the asked status) when it's ready; otherwise leave it as a draft and say why."""
    det = _detail(conn, slug)
    missing = [c["label"] for c in det["checks"] if not c["done"] and not c.get("optional")]
    want = status or "live"
    if want != "draft" and missing:
        print(f"    → left as a draft. Still to do: {'; '.join(missing)}")
        return "draft"
    conn.execute(
        """UPDATE destinations SET status = %(s)s,
             shown_at = CASE WHEN %(s)s <> 'draft' THEN COALESCE(shown_at, now()) ELSE shown_at END,
             live_at = CASE WHEN %(s)s = 'live' THEN COALESCE(live_at, now()) ELSE live_at END, updated_at = now()
           WHERE slug = %(slug)s""",
        {"s": want, "slug": slug},
    )
    print(f"    → {'live' if want == 'live' else want}")
    return want


def fill_photos(conn: psycopg.Connection, row: dict, d: dict, status: str | None, used: set[str], folder: Path | None = None,
                refresh: bool = False) -> None:
    """For a destination added earlier without enough photos: add photos and photo spot pictures, then open it."""
    print(f"  ~ {d['name']}: adding photos")
    have = conn.execute("SELECT count(*) AS n FROM destination_photos WHERE destination_id = %s", (row["id"],)).fetchone()["n"]
    got, local_shots = local_photos(folder, d)
    if refresh and len(got) >= MIN_PHOTOS:
        # Replace the gallery with the picked photos, and their photo spot pictures too.
        conn.execute("DELETE FROM destination_photos WHERE destination_id = %s", (row["id"],))
        have = 0
        for name, (url, credit) in local_shots.items():
            conn.execute("UPDATE places SET kind = 'photo', tag = 'Photo spot', photo_url = %s, photo_credit = %s "
                         "WHERE destination_id = %s AND name = %s", (url, credit[:80], row["id"], name))
        print(f"    → photos replaced with your {len(got)} picks")
    elif refresh:
        print(f"    → kept the current photos (only {len(got)} picks available)")
        got = []
    elif have >= MIN_PHOTOS:
        got = []  # it already has its photos; only the photo spots are filled in
    elif have + len(got) < MIN_PHOTOS:
        got += gather_photos(d, used, want=max(6 - have - len(got), 0))
    with conn.transaction():
        for i, (url, caption, credit) in enumerate(got):
            conn.execute(
                "INSERT INTO destination_photos (destination_id, url, caption, credit, position) VALUES (%s, %s, %s, %s, %s)",
                (row["id"], url, caption[:120], credit[:80], have + i),
            )
        for name, tip, best, _lat, _lng, words in d["shots"]:
            p = conn.execute("SELECT id, kind, photo_url FROM places WHERE destination_id = %s AND name = %s", (row["id"], name)).fetchone()
            if not p or p["photo_url"]:
                continue
            if name in local_shots:
                url, credit = local_shots[name]
            else:
                hit = commons_photo(words, used, wide=False)
                if not hit:
                    continue
                url, credit = save_media(hit[0]), hit[1]
            conn.execute(
                "UPDATE places SET kind = 'photo', tag = 'Photo spot', best_time = %s, photo_url = %s, photo_credit = %s WHERE id = %s",
                (best, url, credit[:80], p["id"]),
            )
            print(f"      ✓ {name}")
        if row["status"] == "draft":
            _open(conn, row["slug"], status)


def _sample_summaries() -> set[str]:
    try:
        from .seed import DESTINATIONS as SAMPLE
    except Exception:
        return set()
    return {d["summary"] for d in SAMPLE}


def upgrade_details(conn: psycopg.Connection, row: dict, d: dict) -> None:
    """An old sample destination with the same name: give it the full real details. Keeps its photos and stays."""
    print(f"  ↑ {d['name']}: replacing the sample details with the real ones")
    old = conn.execute("SELECT * FROM destinations WHERE id = %s", (row["id"],)).fetchone()
    pics = {
        p["name"]: (p["photo_url"], p["photo_credit"])
        for p in conn.execute("SELECT name, photo_url, photo_credit FROM places WHERE destination_id = %s AND photo_url <> ''", (row["id"],))
    }
    shots = {name: pics[name] for name, *_ in d["shots"] if name in pics}
    with conn.transaction():
        _save(conn, row["id"], build_body(d, shots), old)
        for name, (url, credit) in shots.items():
            conn.execute("UPDATE places SET photo_credit = %s WHERE destination_id = %s AND name = %s AND photo_url = %s",
                         (credit, row["id"], name, url))


def main(argv: list[str]) -> None:
    yes, photos, photos_only = "--yes" in argv, "--no-photos" not in argv, "--photos-only" in argv
    refresh = "--refresh-photos" in argv
    only = next((a.split("=", 1)[1] if "=" in a else argv[argv.index(a) + 1] for a in argv if a.startswith("--only")), "")
    status = next((a.split("=", 1)[1] if "=" in a else argv[argv.index(a) + 1] for a in argv if a.startswith("--status")), None)
    if status not in (None, "draft", "soon", "live"):
        sys.exit("--status must be draft, soon or live")
    wanted = {s.strip() for s in only.split(",") if s.strip()}
    given = next((a.split("=", 1)[1] if "=" in a else argv[argv.index(a) + 1] for a in argv if a.startswith("--photos-from")), "")
    folder = Path(given).expanduser() if given else Path.home() / "Downloads" / "Romoa photos"
    if not folder.is_dir():
        if given:
            sys.exit(f"Photo folder not found: {folder}")
        if yes and photos:
            folder.mkdir(parents=True, exist_ok=True)  # the picked photos are downloaded into it
        else:
            folder = None
    todo = [d for d in DESTINATIONS if not wanted or slugify(d["name"]) in wanted or slugify(d["name"]).split("-")[0] in wanted]

    with psycopg.connect(get_settings().database_url, row_factory=dict_row, autocommit=True) as conn:
        used = {r["url"] for r in conn.execute("SELECT url FROM destination_photos").fetchall()}  # never the same file twice
        rows = {(r["name"].lower(), r["country"].lower()): r
                for r in conn.execute("SELECT id, slug, name, country, status, summary FROM destinations").fetchall()}
        new = [d for d in todo if (d["name"].lower(), d["country"].lower()) not in rows]
        old = [d for d in todo if (d["name"].lower(), d["country"].lower()) in rows]

        print(f"{len(new)} destination(s) to add" + (f", {len(old)} already there" if old else "") + ":")
        print(f"Photos: from {folder}, then Wikimedia Commons for any missing" if folder and photos
              else "Photos: from Wikimedia Commons" if photos else "Photos: none (--no-photos)")
        for d in new:
            print(f"  · {d['name']}, {d['country']} — {len(d['todo'])} things to do, {len(d['shots'])} photo spots")
        samples_found = [d["name"] for d in old if rows[(d["name"].lower(), d["country"].lower())]["summary"] in _sample_summaries()]
        if samples_found:
            print("Old sample versions to upgrade with the real details: " + ", ".join(samples_found))
        if not yes:
            print("\nNothing changed. Run again with --yes to add them" + (" (photos are downloaded from Wikimedia Commons)." if photos else "."))
            return

        print()
        samples = _sample_summaries()
        for d in old:
            row = rows[(d["name"].lower(), d["country"].lower())]
            if row["summary"] in samples or "--update-details" in argv:
                try:
                    upgrade_details(conn, row, d)
                except Exception as e:
                    print(f"    ! couldn't update {d['name']}: {e}")
        done: dict[str, int] = {}
        for d in new:
            try:
                s = add_one(conn, d, photos, status, used, folder)
                done[s] = done.get(s, 0) + 1
            except Exception as e:
                print(f"    ! couldn't add {d['name']}: {e}")
        if photos and old:
            # Added earlier without enough photos (or the photo folder is new): fill them in and open them.
            for d in old:
                row = rows[(d["name"].lower(), d["country"].lower())]
                n = conn.execute("SELECT count(*) AS n FROM destination_photos WHERE destination_id = %s", (row["id"],)).fetchone()["n"]
                empty_spots = conn.execute(
                    "SELECT count(*) AS n FROM places WHERE destination_id = %s AND kind IN ('photo', 'todo') AND photo_url = '' AND name = ANY(%s)",
                    (row["id"], [x[0] for x in d["shots"]]),
                ).fetchone()["n"]
                if n < MIN_PHOTOS or (photos_only and empty_spots) or refresh:
                    try:
                        fill_photos(conn, row, d, status, used, folder, refresh)
                    except Exception as e:
                        print(f"    ! couldn't add photos to {d['name']}: {e}")
        # "When to go" and daily costs, for destinations added before they existed.
        for d in DESTINATIONS:
            conn.execute(
                """UPDATE destinations SET avoid_months = CASE WHEN cardinality(avoid_months) = 0 THEN %s::smallint[] ELSE avoid_months END,
                          day_cost = CASE WHEN day_cost = '{}'::jsonb THEN %s ELSE day_cost END
                   WHERE lower(name) = lower(%s)""",
                (d["avoid_months"], Jsonb(d["day_cost"]), d["name"]),
            )
        # Local tips (essentials, customs, opening hours, time zone) where a destination has few or none.
        from .local_tips import fill as fill_tips

        print(f"Local tips added for {fill_tips(conn, replace='--update-tips' in sys.argv)} destinations.")
        from .destination_tags import fill as fill_tags

        print(f"Explore tags added for {fill_tags(conn)} destinations.")
        # The starting trending order, for destinations that don't have one yet.
        for i, name in enumerate(TRENDING, 1):
            conn.execute("UPDATE destinations SET editorial_rank = %s WHERE lower(name) = lower(%s) AND editorial_rank IS NULL", (i, name))
        print("\nDone. " + ", ".join(f"{n} {s}" for s, n in done.items()) if done else "\nDone.")
        print("Open Admin › Destinations to check or change anything.")


if __name__ == "__main__":
    main(sys.argv[1:])
