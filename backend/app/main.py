from app.config import settings  # first: loads .env and refuses an unsafe production config

import time

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.database import check_connection
from app.db_bootstrap import bootstrap
from app.logging_config import log
from app.middleware import install_middleware
from app.routers import users, resume, github, ocr_uploads, report, auth, mock, plan, daily, reminders, interview, assistant, profile, admin

# Schema: Alembic migrations in development, nothing in production (the container entrypoint
# migrates first), create_all under pytest. See app/db_bootstrap.py and DB_BOOTSTRAP.
bootstrap()

app = FastAPI(
    title="SkillDNA AI",
    description="AI-powered career assessment platform — consolidates resume, "
                 "GitHub, LinkedIn, and certificate data into one composite score.",
    version=__version__,
)

install_middleware(app)

# Added last so it is the outermost layer: error and 429 responses get CORS headers too.
# Origins are explicit (see app.config); "*" is only possible in development and is refused
# in production. The frontend authenticates with a bearer header, not cookies, so
# credentials are off. Methods and headers are exactly what frontend/src/lib/api.js sends.
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Retry-After", "X-Request-ID"],
    max_age=600,
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(resume.router)
app.include_router(github.router)
app.include_router(ocr_uploads.router)
app.include_router(report.router)
app.include_router(mock.router)
app.include_router(plan.router)
app.include_router(daily.router)
app.include_router(reminders.router)
app.include_router(interview.router)
app.include_router(assistant.router)
app.include_router(profile.router)
app.include_router(admin.router)

log.info("startup", extra={"env": settings.env, "version": __version__, "cors_origins": list(settings.cors_origins)})


@app.get("/")
def root():
    return {"status": "ok", "service": "SkillDNA AI backend", "version": __version__}


if settings.is_production and settings.is_sqlite:
    log.warning("sqlite_in_production", extra={"fix": "set DATABASE_URL to PostgreSQL; this file is lost on redeploy"})

_database_ok_at: float | None = None


@app.get("/health")
def health():
    """Liveness plus a database round trip. 503 when the database does not answer.

    With HEALTH_DB_CACHE_SECONDS set, a good answer is trusted for that long: a host that checks
    every few seconds would otherwise never let a scale-to-zero database sleep. A failure is
    never remembered."""
    global _database_ok_at
    keep = settings.health_db_cache_seconds
    if keep and _database_ok_at is not None and time.monotonic() - _database_ok_at < keep:
        return {"status": "healthy"}
    if not check_connection():
        _database_ok_at = None
        log.error("health_check_failed", extra={"component": "database"})
        return JSONResponse(status_code=503, content={"status": "unhealthy"})
    _database_ok_at = time.monotonic()
    return {"status": "healthy"}
