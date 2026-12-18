"""Romoa API entry point:  uvicorn app.main:app --reload"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .config import get_settings
from .errors import error_body, psycopg_error_handler
from .routers import (
    romoa_messages,
    admin,
    admin_destinations,
    admin_tools,
    auth,
    bookings,
    biz_tools,
    business,
    conversations,
    destinations,
    disputes,
    help,
    memories,
    stays,
    tools,
    trips,
)

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    db.open_pool(settings.database_url, settings.pool_max_size)
    try:
        yield
    finally:
        db.close_pool()


async def http_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)
    detail = exc.detail
    if isinstance(detail, dict) and "code" in detail:
        body = {"error": detail}
    else:
        body = error_body("http_error", str(detail))
    return JSONResponse(body, status_code=exc.status_code, headers=getattr(exc, "headers", None))


async def validation_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    fields = [{"field": ".".join(str(p) for p in err["loc"] if p != "body"), "message": err["msg"]} for err in exc.errors()]
    body = error_body("invalid_input", "Some fields need fixing.")
    body["error"]["fields"] = jsonable_encoder(fields)
    return JSONResponse(body, status_code=422)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Romoa API",
        version="0.1.0",
        description="Trips, trusted local services and safety in one app.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(psycopg.Error, psycopg_error_handler)

    for module in (auth, tools, destinations, stays, bookings, conversations, business, biz_tools, disputes, help, admin, admin_tools,
                   admin_destinations, trips, memories, romoa_messages):
        app.include_router(module.router)
    app.include_router(stays.services_router)
    # Uploaded memory photos. Names are long and random, so they can't be guessed.
    app.mount("/media", StaticFiles(directory=memories.media_dir()), name="media")

    @app.get("/health", tags=["system"])
    def health() -> dict:
        with db.get_pool().connection() as conn:
            conn.execute("SELECT 1")
        return {"status": "ok"}

    return app


app = create_app()
