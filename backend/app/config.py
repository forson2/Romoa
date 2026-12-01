"""Settings, read from environment variables (or a .env file in the backend folder)."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel, Field, field_validator


def _load_env_file(path: Path) -> None:
    """Load KEY=VALUE lines from .env without overriding real environment variables."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


class Settings(BaseModel):
    database_url: str
    jwt_secret: str = Field(min_length=32)
    jwt_ttl_minutes: int = Field(default=60 * 24 * 7, ge=5)
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    allow_test_payments: bool = False
    pool_max_size: int = Field(default=10, ge=1)
    # Email. With no SMTP host, codes are printed in the server terminal instead of sent (for local testing).
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    mail_from: str = "Romoa <no-reply@romoa.app>"
    # Where uploaded photos are kept, served at /media.
    media_dir: str = str(Path(__file__).resolve().parent.parent / "media")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split(cls, v: object) -> object:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v


def _env_bool(name: str, default: bool) -> bool:
    v = os.environ.get(name)
    if v is None:
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}


@lru_cache
def get_settings() -> Settings:
    _load_env_file(Path(__file__).resolve().parent.parent / ".env")
    try:
        database_url = os.environ["ROMOA_DATABASE_URL"]
        jwt_secret = os.environ["ROMOA_JWT_SECRET"]
    except KeyError as missing:
        raise RuntimeError(f"Missing setting {missing.args[0]}. Copy .env.example to .env and fill it in.") from None
    return Settings(
        database_url=database_url,
        jwt_secret=jwt_secret,
        jwt_ttl_minutes=int(os.environ.get("ROMOA_JWT_TTL_MINUTES", 60 * 24 * 7)),
        cors_origins=os.environ.get("ROMOA_CORS_ORIGINS", "http://localhost:3000"),
        allow_test_payments=_env_bool("ROMOA_ALLOW_TEST_PAYMENTS", False),
        **({"media_dir": os.environ["ROMOA_MEDIA_DIR"]} if os.environ.get("ROMOA_MEDIA_DIR") else {}),
        pool_max_size=int(os.environ.get("ROMOA_POOL_MAX_SIZE", 10)),
        smtp_host=os.environ.get("ROMOA_SMTP_HOST") or None,
        smtp_port=int(os.environ.get("ROMOA_SMTP_PORT", 587)),
        smtp_user=os.environ.get("ROMOA_SMTP_USER") or None,
        smtp_password=os.environ.get("ROMOA_SMTP_PASSWORD") or None,
        mail_from=os.environ.get("ROMOA_MAIL_FROM", "Romoa <no-reply@romoa.app>"),
    )
