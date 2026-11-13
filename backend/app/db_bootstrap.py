"""Bring the database schema up to date.

    python -m app.db_bootstrap          wait for the database, then migrate to head

Three situations are handled by ``migrate()``:

  empty      no tables: run every migration.
  versioned  Alembic already tracks it: run whatever is new.
  legacy     tables exist but Alembic has never seen it (a database made by the old
             ``create_all()`` + ``ensure_columns()`` start-up). It is adopted, not rebuilt:
             the old column fix-ups are applied once, the database is stamped at the
             baseline revision, and the migrations after the baseline then run. Its data is
             left in place.

What the app does on start-up is chosen by DB_BOOTSTRAP (see app.config): ``migrate`` in
development, ``none`` in production (the container entrypoint runs this module first), and
``create_all`` under pytest.
"""
import sys
import time
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, pool, text

from app.config import normalise_database_url, settings
from app.database import engine_options
from app.logging_config import log

BACKEND_DIR = Path(__file__).resolve().parent.parent
BASELINE_REVISION = "0001_baseline"
VERSION_TABLE = "alembic_version"

# The tables the baseline migration creates. Kept in step with it by tests/test_db_migrations.py.
BASELINE_TABLES = frozenset({
    "users", "answer_fingerprints", "daily_attempts", "interview_sessions", "mock_sessions",
    "phase_attempts", "plan_baselines", "plan_snapshots", "plan_tasks", "reminder_settings",
    "skill_scores", "submissions", "extracted_skills",
})

# Columns that were added to SQLite databases by the old ensure_columns(). Frozen: new
# schema changes are Alembic migrations, never additions to this list.
_LEGACY_SQLITE_COLUMNS = (
    ("users", "email_canonical", "VARCHAR"),
    ("users", "target_role", "VARCHAR"),
    ("users", "assistant_context", "BOOLEAN NOT NULL DEFAULT 1"),
    ("submissions", "detected_name", "VARCHAR"),
    ("submissions", "content_hash", "VARCHAR"),
    ("mock_sessions", "integrity_points", "FLOAT NOT NULL DEFAULT 0"),
    ("mock_sessions", "integrity_flags", "JSON"),
    ("mock_sessions", "end_reason", "VARCHAR"),
    ("interview_sessions", "integrity_points", "FLOAT NOT NULL DEFAULT 0"),
    ("interview_sessions", "integrity_flags", "JSON"),
    ("interview_sessions", "end_reason", "VARCHAR"),
)
_LEGACY_SQLITE_INDEXES = (
    ("ix_users_email_canonical", "users", "email_canonical"),
    ("ix_submissions_content_hash", "submissions", "content_hash"),
)


def alembic_config(url: str | None = None) -> Config:
    """Alembic config that works from any working directory and leaves logging alone."""
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    cfg.attributes["configure_logging"] = False
    if url:
        cfg.attributes["url"] = url
    return cfg


def head_revision() -> str:
    return ScriptDirectory.from_config(alembic_config()).get_current_head()


def _engine(url: str):
    return create_engine(url, poolclass=pool.NullPool, **engine_options(url, pooled=False))


def current_revision(url: str | None = None) -> str | None:
    """The revision the database is at, or None if Alembic has never run on it."""
    url = normalise_database_url(url or settings.database_url)
    engine = _engine(url)
    try:
        with engine.connect() as conn:
            return MigrationContext.configure(conn).get_current_revision()
    finally:
        engine.dispose()


def database_state(url: str | None = None) -> str:
    """'empty', 'legacy' or 'versioned' (see the module docstring)."""
    url = normalise_database_url(url or settings.database_url)
    engine = _engine(url)
    try:
        with engine.connect() as conn:
            tables = set(inspect(conn).get_table_names())
            if VERSION_TABLE in tables and MigrationContext.configure(conn).get_current_revision():
                return "versioned"
            return "legacy" if tables & BASELINE_TABLES else "empty"
    finally:
        engine.dispose()


def _apply_legacy_sqlite_fixups(url: str) -> list[str]:
    """What ensure_columns() used to do on every start, done once while adopting the database."""
    from app.services.account_rules import canonical_email

    added: list[str] = []
    engine = _engine(url)
    try:
        with engine.begin() as conn:
            tables = set(inspect(conn).get_table_names())
            for table, column, ddl in _LEGACY_SQLITE_COLUMNS:
                if table not in tables:
                    continue
                existing = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({table})")}
                if column in existing:
                    continue
                conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")
                added.append(f"{table}.{column}")
                if (table, column) == ("users", "email_canonical"):
                    for user_id, email in conn.exec_driver_sql("SELECT id, email FROM users").fetchall():
                        conn.exec_driver_sql("UPDATE users SET email_canonical = ? WHERE id = ?",
                                             (canonical_email(email), user_id))
            for name, table, column in _LEGACY_SQLITE_INDEXES:
                if table in tables:
                    conn.exec_driver_sql(f"CREATE INDEX IF NOT EXISTS {name} ON {table} ({column})")
    finally:
        engine.dispose()
    return added


def migrate(url: str | None = None) -> dict:
    """Migrate to head, adopting a pre-Alembic database first. Returns what happened."""
    url = normalise_database_url(url or settings.database_url)
    cfg = alembic_config(url)
    state = database_state(url)
    before = current_revision(url)
    adopted_columns: list[str] = []
    stamped = False

    if state == "legacy":
        if url.startswith("sqlite"):
            adopted_columns = _apply_legacy_sqlite_fixups(url)
        engine = _engine(url)
        try:
            with engine.connect() as conn:
                present = set(inspect(conn).get_table_names())
        finally:
            engine.dispose()
        if BASELINE_TABLES <= present:
            # Everything the baseline would create is already here: record that, create nothing.
            command.stamp(cfg, BASELINE_REVISION)
            stamped = True
        else:
            # An older database that predates some tables. The baseline is CREATE ... IF NOT
            # EXISTS throughout, so this adds only what is missing and touches nothing else.
            command.upgrade(cfg, BASELINE_REVISION)

    command.upgrade(cfg, "head")
    after = current_revision(url)
    result = {"state": state, "from_revision": before, "to_revision": after,
              "stamped_baseline": stamped, "legacy_columns_added": adopted_columns}
    log.info("db_migrated", extra=result)
    return result


def wait_for_database(url: str | None = None, timeout: float = 60.0, interval: float = 2.0) -> None:
    """Block until the database accepts a connection. Raises TimeoutError after `timeout` seconds."""
    url = normalise_database_url(url or settings.database_url)
    deadline = time.monotonic() + timeout
    attempt = 0
    while True:
        attempt += 1
        engine = _engine(url)
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return
        except Exception as exc:
            if time.monotonic() >= deadline:
                raise TimeoutError(f"Database did not accept a connection within {timeout:.0f} s "
                                   f"({type(exc).__name__}).") from None
            log.warning("db_not_ready", extra={"attempt": attempt, "error_type": type(exc).__name__})
            time.sleep(interval)
        finally:
            engine.dispose()


def bootstrap() -> None:
    """Called once when the app starts. Behaviour is chosen by DB_BOOTSTRAP."""
    mode = settings.db_bootstrap
    if mode == "migrate":
        migrate()
    elif mode == "create_all":
        from app.database import Base, engine
        import app.models.db_models  # noqa: F401

        Base.metadata.create_all(bind=engine)
    else:
        # Migrations are someone else's job here; just say so loudly if they were not run.
        try:
            current, head = current_revision(), head_revision()
        except Exception as exc:
            log.error("db_revision_check_failed", extra={"error_type": type(exc).__name__})
            return
        if current != head:
            log.error("db_schema_out_of_date", extra={
                "current_revision": current, "head_revision": head,
                "fix": "run `python -m app.db_bootstrap` (or `alembic upgrade head`) from backend/"})


def main() -> int:
    try:
        wait_for_database()
        result = migrate()
    except Exception as exc:
        print(f"Database migration failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    print(f"Database is at revision {result['to_revision']} "
          f"(was {result['from_revision'] or 'not under Alembic'}, {result['state']}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
