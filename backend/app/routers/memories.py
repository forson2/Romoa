"""Memories: photos and a few words for a day of your trip."""

from __future__ import annotations

import base64
import binascii
import secrets
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, status
from psycopg import Connection

from ..config import get_settings
from ..deps import Conn, VerifiedUser, api_error
from ..schemas import MemoryIn, MemoryOut, MemoryPhotoOut, PhotoUploadIn

router = APIRouter(tags=["memories"])

MAX_BYTES = 6 * 1024 * 1024
MAX_UNUSED = 60  # photos uploaded but not yet in a memory
_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
_MAGIC = {"image/jpeg": (b"\xff\xd8\xff",), "image/png": (b"\x89PNG\r\n\x1a\n",), "image/webp": (b"RIFF",)}


def media_dir() -> Path:
    path = Path(get_settings().media_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _url(path: str) -> str:
    return f"/media/{path}"


def _remove_file(path: str) -> None:
    try:
        (media_dir() / path).unlink(missing_ok=True)
    except OSError:
        pass  # a leftover file is harmless; the row is gone


@router.post("/photos", response_model=MemoryPhotoOut, status_code=status.HTTP_201_CREATED)
def upload_photo(body: PhotoUploadIn, conn: Conn, user: VerifiedUser) -> dict:
    """Upload one photo (base64). Use its id when you save a memory."""
    try:
        raw = base64.b64decode(body.data, validate=True)
    except (binascii.Error, ValueError):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_photo", "That photo could not be read.") from None
    if len(raw) > MAX_BYTES:
        raise api_error(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "photo_too_large", "Photos can be up to 6 MB.")
    if not raw.startswith(_MAGIC[body.content_type]) or (body.content_type == "image/webp" and raw[8:12] != b"WEBP"):
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_photo", "That file is not a JPEG, PNG or WebP photo.")
    unused = conn.execute("SELECT count(*) AS n FROM memory_photos WHERE user_id = %s AND memory_id IS NULL", (user["id"],)).fetchone()["n"]
    if unused >= MAX_UNUSED:
        raise api_error(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_photos", "Save your memory first, then add more photos.")
    name = f"{secrets.token_urlsafe(24)}.{_EXT[body.content_type]}"
    (media_dir() / name).write_bytes(raw)
    row = conn.execute(
        "INSERT INTO memory_photos (user_id, path) VALUES (%s, %s) RETURNING id, path, plan_item_id, is_cover",
        (user["id"], name),
    ).fetchone()
    return {"id": row["id"], "url": _url(row["path"]), "plan_item_id": None, "is_cover": False}


def _own_trip(conn: Connection, trip_id: UUID, user: dict) -> dict:
    trip = conn.execute("SELECT id, day_count FROM trips WHERE id = %s AND user_id = %s", (trip_id, user["id"])).fetchone()
    if trip is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "trip_not_found", "Trip not found.")
    return trip


def _memory_view(conn: Connection, memory: dict) -> dict:
    photos = conn.execute(
        "SELECT id, path, plan_item_id, is_cover FROM memory_photos WHERE memory_id = %s ORDER BY position, id", (memory["id"],)
    ).fetchall()
    return {
        **memory,
        "photos": [{"id": p["id"], "url": _url(p["path"]), "plan_item_id": p["plan_item_id"], "is_cover": p["is_cover"]} for p in photos],
    }


_MEMORY_COLS = "id, trip_id, day, mood, story, visibility, created_at, updated_at"


@router.get("/trips/{trip_id}/memories", response_model=list[MemoryOut])
def trip_memories(trip_id: UUID, conn: Conn, user: VerifiedUser) -> list[dict]:
    _own_trip(conn, trip_id, user)
    rows = conn.execute(f"SELECT {_MEMORY_COLS} FROM memories WHERE trip_id = %s ORDER BY day", (trip_id,)).fetchall()
    return [_memory_view(conn, m) for m in rows]


@router.put("/trips/{trip_id}/memories/{day}", response_model=MemoryOut)
def save_memory(trip_id: UUID, day: int, body: MemoryIn, conn: Conn, user: VerifiedUser) -> dict:
    """Create or replace the memory for one day. Photos not listed in photo_ids are deleted."""
    trip = _own_trip(conn, trip_id, user)
    if not 0 <= day < trip["day_count"]:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_day", f"This trip has {trip['day_count']} days.")
    ids = list(dict.fromkeys(body.photo_ids))
    if body.cover_photo_id is not None and body.cover_photo_id not in ids:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_photo", "The cover must be one of the memory's photos.")

    memory = conn.execute(
        f"""INSERT INTO memories (trip_id, day, mood, story, visibility) VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (trip_id, day) DO UPDATE
              SET mood = EXCLUDED.mood, story = EXCLUDED.story, visibility = EXCLUDED.visibility, updated_at = now()
            RETURNING {_MEMORY_COLS}""",
        (trip_id, day, body.mood, body.story, body.visibility),
    ).fetchone()

    # The photos must be yours, and either new or already in this memory.
    if ids:
        found = conn.execute(
            """SELECT id FROM memory_photos WHERE id = ANY(%s) AND user_id = %s AND (memory_id IS NULL OR memory_id = %s)""",
            (ids, user["id"], memory["id"]),
        ).fetchall()
        if len(found) != len(ids):
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_photo", "One of the photos isn't yours or is in another memory.")
    items = {r["id"] for r in conn.execute("SELECT id FROM plan_items WHERE trip_id = %s AND day = %s", (trip_id, day)).fetchall()}
    for photo_id, item_id in body.moment_photos.items():
        if item_id not in items or photo_id not in ids:
            raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_reference", "A moment photo doesn't match this day's plan.")

    dropped = conn.execute(
        "DELETE FROM memory_photos WHERE memory_id = %s AND NOT (id = ANY(%s)) RETURNING path", (memory["id"], ids)
    ).fetchall()
    for position, photo_id in enumerate(ids):
        conn.execute(
            """UPDATE memory_photos SET memory_id = %s, position = %s, is_cover = %s, plan_item_id = %s WHERE id = %s""",
            (memory["id"], position, photo_id == body.cover_photo_id, body.moment_photos.get(photo_id), photo_id),
        )
    for row in dropped:
        _remove_file(row["path"])
    return _memory_view(conn, memory)


@router.delete("/trips/{trip_id}/memories/{day}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(trip_id: UUID, day: int, conn: Conn, user: VerifiedUser) -> None:
    _own_trip(conn, trip_id, user)
    paths = conn.execute(
        """DELETE FROM memory_photos WHERE memory_id = (SELECT id FROM memories WHERE trip_id = %s AND day = %s) RETURNING path""",
        (trip_id, day),
    ).fetchall()
    conn.execute("DELETE FROM memories WHERE trip_id = %s AND day = %s", (trip_id, day))
    for row in paths:
        _remove_file(row["path"])
