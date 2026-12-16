"""Turns database errors into clear API errors: {"error": {"code": ..., "message": ...}}."""

from __future__ import annotations

import logging

import psycopg
from fastapi import Request
from fastapi.responses import JSONResponse
from psycopg import errors as pg

log = logging.getLogger("romoa")

# Codes raised by the SQL functions in migrations/001_init.sql.
RULE_STATUS: dict[str, int] = {
    "forbidden": 403,
    "booking_not_found": 404,
    "listing_not_found": 404,
    "room_not_found": 404,
    "room_unavailable": 409,
    "listing_not_bookable": 409,
    "invalid_state": 409,
    "booking_expired": 409,
    "too_early": 409,
    "invalid_dates": 422,
    "too_many_guests": 422,
    "invalid_extras": 422,
    "listing_incomplete": 422,
    "cannot_book_own_listing": 422,
    "amount_mismatch": 400,
    "bad_amount": 422,
    "dispute_not_found": 404,
    "destination_not_open": 409,
}


def error_body(code: str, message: str) -> dict:
    return {"error": {"code": code, "message": message}}


def classify(exc: psycopg.Error) -> tuple[int, str, str] | None:
    """Return (status, code, message) for errors a user can cause, or None for real faults."""
    diag = exc.diag
    if isinstance(exc, pg.RaiseException):
        code = diag.message_primary or ""
        if code in RULE_STATUS:
            return RULE_STATUS[code], code, diag.message_hint or code.replace("_", " ").capitalize() + "."
        return None
    if isinstance(exc, pg.UniqueViolation):
        return 409, "already_exists", "That already exists."
    if isinstance(exc, pg.ForeignKeyViolation):
        return 422, "invalid_reference", "Something this refers to does not exist."
    if isinstance(
        exc,
        (
            pg.CheckViolation,
            pg.NotNullViolation,
            pg.InvalidTextRepresentation,
            pg.InvalidDatetimeFormat,
            pg.NumericValueOutOfRange,
            pg.StringDataRightTruncation,
        ),
    ):
        return 422, "invalid_input", "Some of the values are not allowed."
    return None


async def psycopg_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, psycopg.Error)
    found = classify(exc)
    if found is None:
        log.exception("Database error", exc_info=exc)
        return JSONResponse(error_body("server_error", "Something went wrong. Please try again."), status_code=500)
    status, code, message = found
    return JSONResponse(error_body(code, message), status_code=status)
