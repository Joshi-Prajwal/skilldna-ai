"""Application settings, read from the environment once.

Import ``settings`` from here instead of calling ``os.getenv`` in other modules. This module
loads ``.env`` itself, so the values are the same whatever the import order.

Production (``ENV=production``) refuses to start with an unsafe configuration:
  - SECRET_KEY missing, shorter than 32 characters, or the development default
  - CORS_ORIGINS missing or containing "*"
Development falls back to safe local defaults and warns loudly about the secret.

GITHUB_TOKEN, ANTHROPIC_API_KEY, ANTHROPIC_MODEL and TESSERACT_CMD are optional integrations
and are still read where they are used.
"""
import os
import warnings
from collections.abc import Mapping
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()

DEV_SECRET_KEY = "dev-secret-change-me-in-production"
MIN_SECRET_LENGTH = 32
DEV_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
)
PRODUCTION_NAMES = {"production", "prod"}


DB_BOOTSTRAP_MODES = {"migrate", "create_all", "none"}


class ConfigError(RuntimeError):
    """The environment is not safe to start with."""


def normalise_database_url(url: str) -> str:
    """Make every PostgreSQL URL use the psycopg (v3) driver.

    Hosting providers hand out ``postgres://`` (Heroku, Render, Supabase) or ``postgresql://``.
    SQLAlchemy rejects the first and would pick psycopg2 for the second, which is not
    installed. A URL that already names a driver (``postgresql+something://``) is left alone.
    """
    url = (url or "").strip()
    for prefix in ("postgres://", "postgresql://"):
        if url.lower().startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


@dataclass(frozen=True)
class Settings:
    env: str
    secret_key: str
    cors_origins: tuple[str, ...]
    database_url: str
    db_bootstrap: str
    jwt_ttl_minutes: int
    max_upload_bytes: int
    max_request_bytes: int
    max_pdf_pages: int
    max_image_pixels: int
    max_files_per_batch: int
    rate_limit_enabled: bool
    rate_limit_auth_per_minute: int
    rate_limit_upload_per_minute: int
    rate_limit_llm_per_minute: int
    login_max_failures: int
    login_lockout_seconds: int
    login_lockout_max_seconds: int
    trust_proxy_headers: bool
    client_ip_header: str
    health_db_cache_seconds: int
    demo_mode: bool
    rate_limit_demo_per_minute: int
    admin_emails: tuple[str, ...]
    log_level: str

    @property
    def is_production(self) -> bool:
        return self.env in PRODUCTION_NAMES

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")


def _flag(value: str | None, default: bool) -> bool:
    if value is None or not value.strip():
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _positive_int(env: Mapping[str, str], name: str, default: int) -> int:
    raw = (env.get(name) or "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise ConfigError(f"{name} must be a whole number, got {raw!r}.") from None
    if value <= 0:
        raise ConfigError(f"{name} must be greater than zero, got {value}.")
    return value


def _secret_key(env: Mapping[str, str], production: bool) -> str:
    secret = (env.get("SECRET_KEY") or "").strip()
    if production:
        hint = ' Generate one with: python -c "import secrets; print(secrets.token_hex(32))"'
        if not secret:
            raise ConfigError("SECRET_KEY is not set. It is required when ENV=production." + hint)
        if secret == DEV_SECRET_KEY:
            raise ConfigError("SECRET_KEY is the development default. Set a real secret in production." + hint)
        if len(secret) < MIN_SECRET_LENGTH:
            raise ConfigError(
                f"SECRET_KEY is {len(secret)} characters; production needs at least {MIN_SECRET_LENGTH}." + hint
            )
        return secret
    if not secret:
        warnings.warn(
            "SECRET_KEY is not set: using the built-in development secret. Anyone can forge "
            "login tokens for this server. Never run like this outside local development.",
            RuntimeWarning,
            stacklevel=3,
        )
        return DEV_SECRET_KEY
    if secret == DEV_SECRET_KEY or len(secret) < MIN_SECRET_LENGTH:
        warnings.warn(
            "SECRET_KEY is weak (the development default, or shorter than "
            f"{MIN_SECRET_LENGTH} characters). This is refused when ENV=production.",
            RuntimeWarning,
            stacklevel=3,
        )
    return secret


def _cors_origins(env: Mapping[str, str], production: bool) -> tuple[str, ...]:
    raw = (env.get("CORS_ORIGINS") or "").strip()
    origins = tuple(o.strip().rstrip("/") for o in raw.split(",") if o.strip())
    if production:
        if not origins:
            raise ConfigError(
                "CORS_ORIGINS is not set. In production list the exact frontend origin(s), "
                "for example CORS_ORIGINS=https://joshi-prajwal.github.io"
            )
        if any("*" in o for o in origins):
            raise ConfigError('CORS_ORIGINS must not contain "*" in production. List the exact frontend origin(s).')
        return origins
    if not origins:
        return DEV_CORS_ORIGINS
    if "*" in origins:
        warnings.warn(
            'CORS_ORIGINS is "*": any website can call this API. This is refused when ENV=production.',
            RuntimeWarning,
            stacklevel=3,
        )
        return ("*",)
    return origins


def _db_bootstrap(env: Mapping[str, str], production: bool) -> str:
    """What the app does to the schema when it starts.

    migrate     run Alembic to head (adopting an existing pre-Alembic database first)
    create_all  create tables straight from the models, no migrations (the test suite)
    none        touch nothing; migrations are a separate deploy step

    Development defaults to migrate, so a fresh clone works with no extra command.
    Production defaults to none: the container entrypoint runs ``python -m app.db_bootstrap``
    once, before the workers start, so several workers never race to migrate.
    """
    mode = (env.get("DB_BOOTSTRAP") or "").strip().lower()
    if not mode:
        return "none" if production else "migrate"
    if mode not in DB_BOOTSTRAP_MODES:
        raise ConfigError(f"DB_BOOTSTRAP must be one of {sorted(DB_BOOTSTRAP_MODES)}, got {mode!r}.")
    return mode


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    """Build settings from a mapping (the process environment by default). Raises ConfigError."""
    env = os.environ if env is None else env
    name = (env.get("ENV") or env.get("APP_ENV") or "development").strip().lower()
    production = name in PRODUCTION_NAMES
    max_upload_mb = _positive_int(env, "MAX_UPLOAD_MB", 10)
    return Settings(
        env=name,
        secret_key=_secret_key(env, production),
        cors_origins=_cors_origins(env, production),
        database_url=normalise_database_url(env.get("DATABASE_URL") or "") or "sqlite:///./skilldna.db",
        db_bootstrap=_db_bootstrap(env, production),
        jwt_ttl_minutes=_positive_int(env, "JWT_TTL_MINUTES", 7 * 24 * 60),
        max_upload_bytes=max_upload_mb * 1024 * 1024,
        max_request_bytes=_positive_int(env, "MAX_REQUEST_MB", 60) * 1024 * 1024,
        max_pdf_pages=_positive_int(env, "MAX_PDF_PAGES", 15),
        max_image_pixels=_positive_int(env, "MAX_IMAGE_MEGAPIXELS", 40) * 1_000_000,
        max_files_per_batch=_positive_int(env, "MAX_FILES_PER_BATCH", 10),
        rate_limit_enabled=_flag(env.get("RATE_LIMIT_ENABLED"), True),
        rate_limit_auth_per_minute=_positive_int(env, "RATE_LIMIT_AUTH_PER_MINUTE", 10),
        rate_limit_upload_per_minute=_positive_int(env, "RATE_LIMIT_UPLOAD_PER_MINUTE", 20),
        rate_limit_llm_per_minute=_positive_int(env, "RATE_LIMIT_LLM_PER_MINUTE", 30),
        login_max_failures=_positive_int(env, "LOGIN_MAX_FAILURES", 5),
        login_lockout_seconds=_positive_int(env, "LOGIN_LOCKOUT_SECONDS", 30),
        login_lockout_max_seconds=_positive_int(env, "LOGIN_LOCKOUT_MAX_SECONDS", 900),
        trust_proxy_headers=_flag(env.get("TRUST_PROXY_HEADERS"), False),
        # A header the proxy sets to the caller's address and overwrites if the caller sent one
        # (cf-connecting-ip behind Cloudflare). X-Forwarded-For can be added to by the caller.
        client_ip_header=(env.get("CLIENT_IP_HEADER") or "").strip().lower(),
        # How long /health trusts its last good database answer. 0 asks every time.
        health_db_cache_seconds=0 if (env.get("HEALTH_DB_CACHE_SECONDS") or "").strip() in ("", "0")
        else _positive_int(env, "HEALTH_DB_CACHE_SECONDS", 1),
        # A public, read-only demo account at POST /auth/demo; see app.services.demo.
        demo_mode=_flag(env.get("DEMO_MODE"), False),
        rate_limit_demo_per_minute=_positive_int(env, "RATE_LIMIT_DEMO_PER_MINUTE", 5),
        # Accounts that become admins when they register or next sign in. Compared with the
        # same rules as sign-in (case and Gmail dots ignored); see app.services.admin.
        admin_emails=tuple(e.strip().lower() for e in (env.get("ADMIN_EMAILS") or "").split(",") if e.strip()),
        log_level=(env.get("LOG_LEVEL") or "INFO").strip().upper(),
    )


settings = load_settings()
