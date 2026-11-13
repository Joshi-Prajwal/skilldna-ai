"""Checks that only mean something on a real PostgreSQL.

Skipped on SQLite. Run them with:

    scripts/test_postgres.sh -m postgres        (or scripts\\test_postgres.ps1 -m postgres)

The rest of the suite also runs against PostgreSQL when started through that script.
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

from app.database import Base, SessionLocal, engine
from app.db_bootstrap import current_revision, head_revision
from app.models.db_models import ActivityLog, MockSession, User
from app.services.activity import log_activity

pytestmark = pytest.mark.postgres


def _user(db, **fields):
    email = f"pg{uuid.uuid4().hex[:12]}@gmail.com"
    user = User(name="Pg Tester", email=email, email_canonical=email, **fields)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_this_really_is_postgresql_through_psycopg():
    assert engine.dialect.name == "postgresql" and engine.dialect.driver == "psycopg"
    with engine.connect() as conn:
        assert conn.execute(text("SELECT 1")).scalar() == 1
        assert int(conn.execute(text("SHOW server_version_num")).scalar()) >= 160000


def test_schema_was_built_by_the_migrations_and_is_at_head():
    assert current_revision() == head_revision()
    assert set(inspect(engine).get_table_names()) == set(Base.metadata.tables) | {"alembic_version"}


def test_models_and_migrations_agree_on_postgresql():
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_type": True})
        assert compare_metadata(context, Base.metadata) == []


def test_every_timestamp_column_is_timestamptz():
    with engine.connect() as conn:
        rows = conn.execute(text(
            "SELECT table_name, column_name, data_type FROM information_schema.columns "
            "WHERE table_schema = current_schema() AND data_type LIKE 'timestamp%'")).fetchall()
    assert len(rows) == 15
    assert {r[2] for r in rows} == {"timestamp with time zone"}


def test_timestamps_do_not_depend_on_the_session_time_zone():
    moment = datetime(2026, 3, 4, 5, 6, 7, tzinfo=timezone.utc)
    db = SessionLocal()
    try:
        db.execute(text("SET TIME ZONE 'Asia/Kolkata'"))
        user = _user(db, created_at=moment)
        user_id = user.id
        db.expire_all()
        assert db.query(User).filter(User.id == user_id).one().created_at == moment
        stored_utc = db.execute(text("SELECT created_at AT TIME ZONE 'UTC' FROM users WHERE id = :id"),
                                {"id": user_id}).scalar()
        assert stored_utc == datetime(2026, 3, 4, 5, 6, 7)
    finally:
        db.close()
    db = SessionLocal()
    try:
        db.execute(text("SET TIME ZONE 'America/New_York'"))
        read = db.query(User).filter(User.id == user_id).one().created_at
        assert read == moment and read.utcoffset() == timedelta(0)
    finally:
        db.close()


def test_json_round_trip_keeps_structure_and_key_order():
    db = SessionLocal()
    try:
        user = _user(db)
        now = datetime.now(timezone.utc)
        answers = {"q2": 1, "q10": "text", "q1": {"nested": [1, None, True]}}
        row = MockSession(user_id=user.id, kind="test", role="Backend Engineer", status="submitted",
                          time_limit_seconds=60, started_at=now, deadline_at=now, questions=[{"id": "q2"}],
                          answers=answers, violations=[])
        db.add(row)
        db.commit()
        db.expire_all()
        loaded = db.query(MockSession).filter(MockSession.id == row.id).one()
        assert loaded.answers == answers and list(loaded.answers) == ["q2", "q10", "q1"]
    finally:
        db.close()


def test_role_check_constraint_and_boolean_defaults_are_enforced():
    db = SessionLocal()
    try:
        user = _user(db)
        assert user.role == "user" and user.is_active is True
        user.role = "root"
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        assert db.query(User).filter(User.is_active.is_(True), User.id == user.id).count() == 1
    finally:
        db.close()


def test_text_comparison_is_case_sensitive_so_emails_must_be_normalised():
    db = SessionLocal()
    try:
        user = _user(db)
        assert db.query(User).filter(User.email_canonical == user.email_canonical.upper()).count() == 0
        assert db.query(User).filter(User.email_canonical == user.email_canonical).count() == 1
    finally:
        db.close()


def test_foreign_keys_are_enforced_and_a_bad_activity_row_cannot_break_the_caller():
    db = SessionLocal()
    try:
        user = _user(db)
        user.name = "Pending Change"                       # the caller's own unsaved work
        log_activity(db, 2_000_000_000, "no_such_user")    # violates the foreign key: must not raise
        db.commit()
        db.expire_all()
        assert db.query(User).filter(User.id == user.id).one().name == "Pending Change"
        assert db.query(ActivityLog).filter(ActivityLog.action == "no_such_user").count() == 0
    finally:
        db.close()


def test_activity_rows_survive_as_anonymous_when_their_user_is_deleted():
    db = SessionLocal()
    try:
        user = _user(db)
        marker = uuid.uuid4().hex
        log_activity(db, user.id, "before_delete", {"marker": marker})
        db.delete(db.query(User).filter(User.id == user.id).one())
        db.commit()
        rows = [r for r in db.query(ActivityLog).filter(ActivityLog.action == "before_delete") if r.details == {"marker": marker}]
        assert len(rows) == 1 and rows[0].user_id is None
    finally:
        db.close()
