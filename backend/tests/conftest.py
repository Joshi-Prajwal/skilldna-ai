"""Shared test setup.

The test modules each call ``os.environ.setdefault("DATABASE_URL", "sqlite:////tmp/...")``
before importing the app. ``/tmp`` does not exist on Windows, so SQLite could not open the
file and every API test failed at collection. pytest imports this file before any test
module, so setting DATABASE_URL here (to the platform's real temp directory) makes those
``setdefault`` calls a no-op. A DATABASE_URL already set in the environment still wins.
"""
import os
import tempfile
import uuid
from pathlib import Path

# The existing suites register dozens of accounts from one test client address, which a
# 10-per-minute sign-in limit would block. The limiter is off by default under pytest;
# test_hardening_limits.py switches it on for the tests that exercise it.
os.environ.setdefault("RATE_LIMIT_ENABLED", "0")
os.environ.setdefault("LOG_LEVEL", "DEBUG")
# Tables come straight from the models here (fast, and what the existing suites assume).
# The migrations themselves are tested in test_db_migrations.py, which also fails if they
# and the models ever disagree. scripts/test_postgres.sh sets DB_BOOTSTRAP=migrate.
os.environ.setdefault("DB_BOOTSTRAP", "create_all")

_db_path = None
if "DATABASE_URL" not in os.environ:
    _db_path = Path(tempfile.gettempdir()) / f"skilldna_test_{uuid.uuid4().hex}.db"
    os.environ["DATABASE_URL"] = f"sqlite:///{_db_path.as_posix()}"


def pytest_sessionfinish(session, exitstatus):
    """Remove the temp database this run created (never one the caller supplied)."""
    if _db_path is None:
        return
    try:
        from app.database import engine
        engine.dispose()
    except Exception:
        pass
    try:
        _db_path.unlink(missing_ok=True)
    except OSError:
        pass


import pytest  # noqa: E402

ON_POSTGRES = os.environ["DATABASE_URL"].lower().startswith(("postgres://", "postgresql"))


def pytest_collection_modifyitems(config, items):
    """Tests marked `postgres` need a real PostgreSQL. On SQLite they are skipped, visibly."""
    if ON_POSTGRES:
        return
    skip = pytest.mark.skip(reason="needs PostgreSQL: run scripts/test_postgres.sh")
    for item in items:
        if "postgres" in item.keywords:
            item.add_marker(skip)


@pytest.fixture(autouse=True)
def _fresh_login_guard():
    """Failed-login counters never leak from one test into the next."""
    from app.services.rate_limit import login_guard
    login_guard.reset()
    yield
    login_guard.reset()


@pytest.fixture
def rate_limits():
    """Turn the rate limiter on for one test, with clean counters, and restore it afterwards."""
    from app.services.rate_limit import limiter
    was_enabled, old_limits = limiter.enabled, dict(limiter.limits)
    limiter.reset()
    limiter.enabled = True
    yield limiter
    limiter.enabled = was_enabled
    limiter.limits.clear()
    limiter.limits.update(old_limits)
    limiter.reset()
