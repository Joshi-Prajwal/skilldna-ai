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
