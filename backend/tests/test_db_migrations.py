"""Alembic migrations: empty database, adopting a pre-Alembic database, and start-up modes."""
import io
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session

from app import db_bootstrap
from app.config import ConfigError, load_settings, normalise_database_url
from app.database import Base, engine_options
from app.db_bootstrap import (
    BASELINE_REVISION, BASELINE_TABLES, alembic_config, current_revision, database_state,
    head_revision, migrate, wait_for_database,
)
from app.models.db_models import ActivityLog, Submission, User

BACKEND = Path(__file__).resolve().parent.parent
HEAD = "0003_submission_files"
STRONG = "k" * 48


def _url(tmp_path, name="app.db"):
    return f"sqlite:///{(tmp_path / name).as_posix()}"


def _path(url):
    return url.replace("sqlite:///", "")


def _tables(url):
    engine = create_engine(url)
    try:
        return set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def _columns(url, table):
    engine = create_engine(url)
    try:
        return {c["name"] for c in inspect(engine).get_columns(table)}
    finally:
        engine.dispose()


# ---------- empty database ----------

def test_head_is_the_latest_migration():
    assert head_revision() == HEAD
    script = ScriptDirectory.from_config(alembic_config())
    assert [r.revision for r in script.walk_revisions()] == [HEAD, "0002_production_schema", BASELINE_REVISION]


def test_upgrade_on_an_empty_database_creates_every_table(tmp_path):
    url = _url(tmp_path)
    assert database_state(url) == "empty"
    result = migrate(url)

    assert result["state"] == "empty" and result["from_revision"] is None
    assert result["to_revision"] == HEAD and result["stamped_baseline"] is False
    assert _tables(url) == set(Base.metadata.tables) | {"alembic_version"}
    assert len(Base.metadata.tables) == 14, "13 original tables plus activity_logs"
    assert database_state(url) == "versioned" and current_revision(url) == HEAD


def test_models_and_migrations_describe_the_same_schema(tmp_path):
    """Fails when a model changes without a migration (or the other way round)."""
    url = _url(tmp_path)
    migrate(url)
    engine = create_engine(url)
    try:
        with engine.connect() as conn:
            context = MigrationContext.configure(conn, opts={"compare_type": True, "render_as_batch": True})
            differences = compare_metadata(context, Base.metadata)
    finally:
        engine.dispose()
    assert differences == [], f"run `alembic revision --autogenerate`: {differences}"


def test_migrated_schema_has_the_new_columns_indexes_and_constraint(tmp_path):
    url = _url(tmp_path)
    migrate(url)
    engine = create_engine(url)
    try:
        insp = inspect(engine)
        users = {c["name"]: c for c in insp.get_columns("users")}
        assert users["role"]["nullable"] is False and users["is_active"]["nullable"] is False
        assert {c["name"] for c in insp.get_check_constraints("users")} == {"ck_users_role"}

        activity = {c["name"]: c for c in insp.get_columns("activity_logs")}
        assert set(activity) == {"id", "user_id", "action", "details", "ip", "created_at"}
        assert activity["user_id"]["nullable"] is True and activity["action"]["nullable"] is False
        fk = insp.get_foreign_keys("activity_logs")[0]
        assert fk["referred_table"] == "users" and fk["options"].get("ondelete") == "SET NULL"

        def indexed(table):
            return {tuple(i["column_names"]) for i in insp.get_indexes(table)}

        assert {("user_id",), ("action",), ("created_at",)} <= indexed("activity_logs")
        assert {("user_id",), ("status",), ("content_hash",)} <= indexed("submissions")
        assert ("submission_id",) in indexed("extracted_skills")
        assert ("user_id",) in indexed("skill_scores")
        assert ("user_id",) in indexed("mock_sessions")
        assert ("day",) in indexed("daily_attempts")
        assert ("email_canonical",) in indexed("users")
    finally:
        engine.dispose()


def test_migrating_twice_changes_nothing(tmp_path):
    url = _url(tmp_path)
    migrate(url)
    before = _tables(url)
    again = migrate(url)
    assert again["state"] == "versioned" and again["from_revision"] == again["to_revision"] == HEAD
    assert _tables(url) == before


def test_downgrade_to_the_baseline_and_back(tmp_path):
    url = _url(tmp_path)
    migrate(url)
    cfg = alembic_config(url)
    command.downgrade(cfg, BASELINE_REVISION)
    assert "activity_logs" not in _tables(url)
    assert not {"role", "is_active"} & _columns(url, "users")
    command.upgrade(cfg, "head")
    assert {"role", "is_active"} <= _columns(url, "users") and "activity_logs" in _tables(url)
    command.downgrade(cfg, "base")
    assert _tables(url) == {"alembic_version"}


def test_baseline_table_list_matches_the_baseline_migration():
    script = ScriptDirectory.from_config(alembic_config())
    baseline = script.get_revision(BASELINE_REVISION).module
    assert set(baseline.BASELINE_TABLES) == set(BASELINE_TABLES)
    assert set(BASELINE_TABLES) == set(Base.metadata.tables) - {"activity_logs"}


# ---------- adopting a database made before Alembic ----------

def _make_pre_alembic_database(url):
    """Exactly what the old start-up produced: every baseline table, no alembic_version."""
    command.upgrade(alembic_config(url), BASELINE_REVISION)
    conn = sqlite3.connect(_path(url))
    conn.execute("DROP TABLE alembic_version")
    conn.execute("INSERT INTO users (id, name, email, email_canonical, assistant_context, hashed_password, created_at) "
                 "VALUES (1, 'Old User', 'old.user@gmail.com', 'olduser@gmail.com', 1, 'salt$hash', '2026-01-02 03:04:05.000000')")
    conn.execute("INSERT INTO submissions (id, user_id, source_type, original_filename, status, created_at) "
                 "VALUES (7, 1, 'resume', 'cv.pdf', 'processed', '2026-01-02 03:05:00.000000')")
    conn.execute("INSERT INTO extracted_skills (id, submission_id, skill_name, category, confidence) "
                 "VALUES (9, 7, 'python', 'Programming Language', 0.8)")
    conn.commit()
    conn.close()


def test_existing_database_is_stamped_not_recreated(tmp_path):
    url = _url(tmp_path)
    _make_pre_alembic_database(url)
    assert database_state(url) == "legacy" and current_revision(url) is None

    result = migrate(url)

    assert result["state"] == "legacy" and result["stamped_baseline"] is True
    assert result["from_revision"] is None and result["to_revision"] == HEAD
    assert result["legacy_columns_added"] == []
    assert database_state(url) == "versioned"

    conn = sqlite3.connect(_path(url))
    # the data is still there: nothing was dropped and re-created
    assert conn.execute("SELECT id, name, email, hashed_password FROM users").fetchall() == [
        (1, "Old User", "old.user@gmail.com", "salt$hash")]
    assert conn.execute("SELECT id, user_id, status FROM submissions").fetchall() == [(7, 1, "processed")]
    assert conn.execute("SELECT id, submission_id, skill_name FROM extracted_skills").fetchall() == [(9, 7, "python")]
    # the migrations after the baseline did run: existing rows got the new columns' defaults
    assert conn.execute("SELECT role, is_active FROM users").fetchall() == [("user", 1)]
    assert conn.execute("SELECT count(*) FROM activity_logs").fetchone() == (0,)
    conn.close()


def test_adopted_database_works_with_the_models(tmp_path):
    from datetime import datetime, timezone

    url = _url(tmp_path)
    _make_pre_alembic_database(url)
    migrate(url)
    engine = create_engine(url, **engine_options(url))
    try:
        with Session(engine) as db:
            user = db.query(User).one()
            assert user.role == "user" and user.is_active is True
            # values the old app stored without a timezone are read as UTC
            assert user.created_at == datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
            assert db.query(Submission).one().extracted_skills[0].skill_name == "python"
            db.add(ActivityLog(user_id=user.id, action="login_success"))
            db.commit()
            assert db.query(ActivityLog).count() == 1
    finally:
        engine.dispose()


def test_much_older_database_gets_missing_columns_and_tables_without_losing_data(tmp_path):
    """A database from before ensure_columns() added its columns, and before later tables existed."""
    url = _url(tmp_path)
    conn = sqlite3.connect(_path(url))
    conn.executescript("""
        CREATE TABLE users (id INTEGER NOT NULL PRIMARY KEY, name VARCHAR NOT NULL, email VARCHAR NOT NULL,
                            hashed_password VARCHAR, created_at DATETIME);
        CREATE TABLE submissions (id INTEGER NOT NULL PRIMARY KEY, user_id INTEGER NOT NULL, source_type VARCHAR NOT NULL,
                                  original_filename VARCHAR, raw_text TEXT, status VARCHAR, error_message TEXT,
                                  created_at DATETIME, FOREIGN KEY(user_id) REFERENCES users (id));
        INSERT INTO users VALUES (1, 'Dotty', 'd.o.t.t.y.name@gmail.com', 'salt$hash', '2025-06-01 10:00:00.000000');
        INSERT INTO users VALUES (2, 'Plain', 'plainname@gmail.com', 'salt$hash', '2025-06-02 10:00:00.000000');
        INSERT INTO submissions VALUES (5, 2, 'resume', 'cv.pdf', 'text', 'processed', NULL, '2025-06-03 10:00:00.000000');
    """)
    conn.commit()
    conn.close()
    assert database_state(url) == "legacy"

    result = migrate(url)

    assert result["state"] == "legacy" and result["to_revision"] == HEAD
    assert result["stamped_baseline"] is False, "tables were missing, so the baseline ran (IF NOT EXISTS)"
    assert {"users.email_canonical", "users.target_role", "users.assistant_context",
            "submissions.detected_name", "submissions.content_hash"} <= set(result["legacy_columns_added"])
    assert _tables(url) == set(Base.metadata.tables) | {"alembic_version"}

    conn = sqlite3.connect(_path(url))
    assert conn.execute("SELECT id, email, email_canonical, assistant_context, role, is_active FROM users ORDER BY id").fetchall() == [
        (1, "d.o.t.t.y.name@gmail.com", "dottyname@gmail.com", 1, "user", 1),
        (2, "plainname@gmail.com", "plainname@gmail.com", 1, "user", 1)]
    assert conn.execute("SELECT id, user_id, status, raw_text FROM submissions").fetchall() == [(5, 2, "processed", "text")]
    conn.close()

    engine = create_engine(url, **engine_options(url))
    try:
        with Session(engine) as db:
            assert {u.email_canonical for u in db.query(User)} == {"dottyname@gmail.com", "plainname@gmail.com"}
    finally:
        engine.dispose()


def test_unrelated_tables_do_not_make_a_database_legacy(tmp_path):
    url = _url(tmp_path)
    conn = sqlite3.connect(_path(url))
    conn.execute("CREATE TABLE something_else (id INTEGER)")
    conn.commit()
    conn.close()
    assert database_state(url) == "empty"
    assert migrate(url)["to_revision"] == HEAD
    assert "something_else" in _tables(url)


# ---------- PostgreSQL, without a server ----------

def test_migrations_render_as_postgresql_sql():
    """Offline mode: no connection is made. Catches SQL that cannot even be generated;
    it does not prove the SQL runs (scripts/test_postgres.sh does that)."""
    buffer = io.StringIO()
    cfg = alembic_config("postgres://user:secret@db.example.com:5432/skilldna")
    cfg.output_buffer = buffer
    command.upgrade(cfg, "head", sql=True)
    sql = buffer.getvalue()

    assert sql.count("CREATE TABLE IF NOT EXISTS") == 13
    assert "CREATE TABLE activity_logs" in sql
    assert "created_at TIMESTAMP WITH TIME ZONE NOT NULL" in sql
    assert "ON DELETE SET NULL" in sql
    assert "ADD COLUMN role VARCHAR(20) DEFAULT 'user' NOT NULL" in sql
    assert "ADD COLUMN is_active BOOLEAN DEFAULT true NOT NULL" in sql
    assert "CONSTRAINT ck_users_role CHECK (role IN ('user', 'admin'))" in sql
    assert sql.count("TYPE TIMESTAMP WITH TIME ZONE USING") == 14
    assert "ALTER TABLE users ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC'" in sql
    for name in ("ix_submissions_user_id", "ix_submissions_status", "ix_extracted_skills_submission_id"):
        assert f"CREATE INDEX {name}" in sql
    assert "DATETIME" not in sql and "PRAGMA" not in sql
    assert "secret" not in sql, "the password must not leak into generated SQL"


# ---------- URL handling and engine options ----------

@pytest.mark.parametrize("given,expected", [
    ("postgres://u:p@host:5432/db", "postgresql+psycopg://u:p@host:5432/db"),
    ("postgresql://u:p@host:5432/db", "postgresql+psycopg://u:p@host:5432/db"),
    ("POSTGRES://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
    ("postgresql://u:p@host:6543/postgres?sslmode=require", "postgresql+psycopg://u:p@host:6543/postgres?sslmode=require"),
    ("postgresql+psycopg://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
    ("postgresql+asyncpg://u:p@host/db", "postgresql+asyncpg://u:p@host/db"),
    ("sqlite:///./skilldna.db", "sqlite:///./skilldna.db"),
    ("  postgres://u:p@host/db  ", "postgresql+psycopg://u:p@host/db"),
    ("", ""),
])
def test_database_urls_are_normalised_to_the_psycopg_driver(given, expected):
    assert normalise_database_url(given) == expected


def test_settings_normalise_the_url_and_default_to_sqlite():
    assert load_settings({"SECRET_KEY": STRONG}).database_url == "sqlite:///./skilldna.db"
    s = load_settings({"SECRET_KEY": STRONG, "DATABASE_URL": "postgres://u:p@h/db"})
    assert s.database_url == "postgresql+psycopg://u:p@h/db" and s.is_postgres and not s.is_sqlite


def test_postgres_urls_build_an_engine_with_pooler_safe_options():
    for url in ("postgres://u:p@localhost:5/x", "postgresql://u:p@localhost:5/x?sslmode=require"):
        normalised = normalise_database_url(url)
        options = engine_options(normalised)
        assert options["connect_args"] == {"prepare_threshold": None}
        assert options["pool_pre_ping"] is True
        engine = create_engine(normalised, **options)  # does not connect
        assert engine.dialect.name == "postgresql" and engine.dialect.driver == "psycopg"
        engine.dispose()
    assert engine_options("sqlite:///x.db") == {"connect_args": {"check_same_thread": False}}


def test_db_bootstrap_defaults_and_validation():
    assert load_settings({"SECRET_KEY": STRONG}).db_bootstrap == "migrate"
    prod = {"ENV": "production", "SECRET_KEY": STRONG, "CORS_ORIGINS": "https://x.example.com"}
    assert load_settings(prod).db_bootstrap == "none"
    assert load_settings({**prod, "DB_BOOTSTRAP": "migrate"}).db_bootstrap == "migrate"
    assert load_settings({"SECRET_KEY": STRONG, "DB_BOOTSTRAP": " Create_All "}).db_bootstrap == "create_all"
    with pytest.raises(ConfigError, match="DB_BOOTSTRAP"):
        load_settings({"SECRET_KEY": STRONG, "DB_BOOTSTRAP": "sometimes"})


def test_wait_for_database_returns_when_reachable_and_times_out_when_not(tmp_path):
    wait_for_database(_url(tmp_path), timeout=5)
    unreachable = f"sqlite:///{(tmp_path / 'no-such-dir' / 'x.db').as_posix()}"
    with pytest.raises(TimeoutError, match="did not accept a connection"):
        wait_for_database(unreachable, timeout=0.3, interval=0.05)


# ---------- what the app does when it starts ----------

def _start_app(tmp_path, **env_overrides):
    url = _url(tmp_path, "boot.db")
    env = dict(os.environ)
    for name in ("ENV", "DB_BOOTSTRAP"):
        env.pop(name, None)
    env.update({"SECRET_KEY": STRONG, "DATABASE_URL": url, "CORS_ORIGINS": "https://x.example.com"})
    env.update(env_overrides)
    result = subprocess.run([sys.executable, "-W", "ignore", "-c", "import app.main"],
                            cwd=BACKEND, env=env, capture_output=True, text=True, timeout=120)
    return url, result


def test_development_start_migrates_a_fresh_database(tmp_path):
    url, result = _start_app(tmp_path)
    assert result.returncode == 0, result.stderr
    assert current_revision(url) == HEAD
    assert _tables(url) == set(Base.metadata.tables) | {"alembic_version"}


def test_development_start_adopts_an_existing_database(tmp_path):
    url = _url(tmp_path, "boot.db")
    _make_pre_alembic_database(url)
    _, result = _start_app(tmp_path)
    assert result.returncode == 0, result.stderr
    assert current_revision(url) == HEAD
    conn = sqlite3.connect(_path(url))
    assert conn.execute("SELECT email, role, is_active FROM users").fetchall() == [("old.user@gmail.com", "user", 1)]
    conn.close()


def test_production_start_does_not_touch_the_schema_and_says_it_is_out_of_date(tmp_path):
    url, result = _start_app(tmp_path, ENV="production")
    assert result.returncode == 0, result.stderr
    assert _tables(url) == set(), "production never migrates on start; the entrypoint does"
    assert "db_schema_out_of_date" in result.stderr and "python -m app.db_bootstrap" in result.stderr


def test_production_start_is_quiet_once_migrated(tmp_path):
    url = _url(tmp_path, "boot.db")
    migrate(url)
    _, result = _start_app(tmp_path, ENV="production")
    assert result.returncode == 0, result.stderr
    assert "db_schema_out_of_date" not in result.stderr


def test_the_entrypoint_command_migrates_and_reports(tmp_path):
    url = _url(tmp_path, "boot.db")
    env = dict(os.environ)
    env.update({"ENV": "production", "SECRET_KEY": STRONG, "CORS_ORIGINS": "https://x.example.com", "DATABASE_URL": url})
    result = subprocess.run([sys.executable, "-W", "ignore", "-m", "app.db_bootstrap"],
                            cwd=BACKEND, env=env, capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stderr
    assert HEAD in result.stdout and current_revision(url) == HEAD


def test_create_all_mode_is_what_the_test_suite_runs_on():
    assert db_bootstrap.settings.db_bootstrap == "create_all" or os.environ.get("DB_BOOTSTRAP") == "migrate"
