"""User role and active flag, UTC timestamps, and behaviour that must be the same on PostgreSQL."""
import io
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import DateTime, create_engine, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateTable

from app.database import Base, SessionLocal
from app.main import app
from app.models.db_models import (
    USER_ROLES, ActivityLog, DailyAttempt, MockSession, PlanTask, ReminderSetting, Submission, User,
)
from app.models.types import UTCDateTime
from app.services import activity
from app.services.rate_limit import login_guard
from app.services.reminders import users_to_email

client = TestClient(app)
PASSWORD = "TestPass123!"
DISABLED = "This account has been disabled."


def _account(name="Role Tester", email=None):
    email = email or f"usr{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}, email, body


def _set(user_id, **fields):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).one()
        for key, value in fields.items():
            setattr(user, key, value)
        db.commit()
    finally:
        db.close()


def _login(email, password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


# ---------- role ----------

def test_new_accounts_are_active_users():
    uid, h, _, body = _account()
    assert body["user"]["role"] == "user"
    assert client.get("/auth/me", headers=h).json()["role"] == "user"
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == uid).one()
        assert user.role == "user" and user.is_active is True
    finally:
        db.close()
    assert USER_ROLES == ("user", "admin")


def test_user_response_keeps_its_old_fields_and_adds_role():
    _, h, email, body = _account()
    assert set(body) == {"token", "user"}
    assert set(body["user"]) == {"id", "name", "email", "created_at", "role"}
    assert set(client.get("/auth/me", headers=h).json()) == {"id", "name", "email", "created_at", "role"}
    assert "is_active" not in body["user"] and "hashed_password" not in body["user"]


def test_role_can_be_admin_and_shows_in_the_api():
    uid, h, email, _ = _account()
    _set(uid, role="admin")
    assert client.get("/auth/me", headers=h).json()["role"] == "admin"
    assert _login(email).json()["user"]["role"] == "admin"


@pytest.mark.parametrize("bad_role", ["root", "Admin", "", "superuser"])
def test_the_database_rejects_any_other_role(bad_role):
    uid, _, _, _ = _account()
    db = SessionLocal()
    try:
        db.query(User).filter(User.id == uid).one().role = bad_role
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        assert db.query(User).filter(User.id == uid).one().role == "user"
    finally:
        db.close()


def test_rows_inserted_without_the_new_columns_get_the_defaults():
    """What an older client, a script or a restore would do: the server defaults apply."""
    email = f"raw{uuid.uuid4().hex[:12]}@gmail.com"
    db = SessionLocal()
    try:
        db.execute(User.__table__.insert().values(name="Raw Insert", email=email, email_canonical=email,
                                                  assistant_context=True))
        db.commit()
        user = db.query(User).filter(User.email == email).one()
        assert user.role == "user" and user.is_active is True
    finally:
        db.close()


# ---------- disabled accounts ----------

def test_disabled_user_cannot_log_in():
    uid, _, email, _ = _account()
    _set(uid, is_active=False)

    r = _login(email)
    assert r.status_code == 403 and r.json() == {"detail": DISABLED}
    assert "token" not in r.json()


def test_disabled_account_is_not_revealed_to_someone_guessing_the_password():
    uid, _, email, _ = _account()
    _set(uid, is_active=False)
    wrong = _login(email, "Wrong-Guess-123!")
    unknown = _login(f"nobody{uuid.uuid4().hex[:10]}@gmail.com", "Wrong-Guess-123!")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Incorrect email or password."}


def test_token_issued_before_the_account_was_disabled_is_rejected_with_401():
    uid, h, _, _ = _account()
    assert client.get("/auth/me", headers=h).status_code == 200
    _set(uid, is_active=False)

    me = client.get("/auth/me", headers=h)
    assert me.status_code == 401 and me.json() == {"detail": DISABLED}
    assert client.get(f"/report/{uid}", headers=h).status_code == 401
    assert client.get("/profile", headers=h).status_code == 401
    assert client.get("/plan", headers=h).status_code == 401
    assert client.get("/daily/today", headers=h).status_code == 401
    assert client.post("/mock/sessions", json={"kind": "test", "role": "Backend Engineer"}, headers=h).status_code == 401
    assert client.post("/interview/sessions", json={"role": "Backend Engineer"}, headers=h).status_code == 401
    assert client.post(f"/resume/upload/{uid}", headers=h,
                       files={"file": ("cv.pdf", b"%PDF-1.4 x", "application/pdf")}).status_code == 401
    assert client.post("/assistant/action", json={"action": "next"}, headers=h).status_code == 401


def test_disabled_user_is_treated_as_signed_out_where_sign_in_is_optional():
    uid, h, _, _ = _account()
    _set(uid, is_active=False)
    r = client.post("/assistant/chat", json={"message": "What is SkillDNA?"}, headers=h)
    assert r.status_code == 200 and r.json()["personalised"] is False


def test_re_enabling_restores_login_and_the_old_token():
    uid, h, email, _ = _account()
    _set(uid, is_active=False)
    assert _login(email).status_code == 403 and client.get("/auth/me", headers=h).status_code == 401
    _set(uid, is_active=True)
    assert _login(email).status_code == 200 and client.get("/auth/me", headers=h).status_code == 200


def test_disabled_login_is_logged_and_does_not_count_towards_the_lockout():
    uid, _, email, _ = _account()
    _set(uid, is_active=False)
    for _ in range(login_guard.max_failures + 2):
        assert _login(email).status_code == 403, "never 429: the password was right every time"
    db = SessionLocal()
    try:
        rows = db.query(ActivityLog).filter(ActivityLog.user_id == uid, ActivityLog.action == activity.LOGIN_FAILURE).all()
        assert len(rows) == login_guard.max_failures + 2
        assert {r.details["reason"] for r in rows} == {"account_disabled"}
        assert db.query(ActivityLog).filter(ActivityLog.user_id == uid,
                                            ActivityLog.action == activity.LOGIN_SUCCESS).count() == 0
    finally:
        db.close()


def test_other_users_are_unaffected_when_one_is_disabled():
    disabled, _, _, _ = _account()
    other, other_headers, other_email, _ = _account()
    _set(disabled, is_active=False)
    assert client.get("/auth/me", headers=other_headers).status_code == 200
    assert _login(other_email).status_code == 200


def test_disabled_users_do_not_get_reminder_emails():
    uid, _, _, _ = _account()
    db = SessionLocal()
    try:
        db.add(ReminderSetting(user_id=uid, email_opt_in=True))
        db.commit()
        day = "2031-01-01"
        assert uid in {u.id for u in users_to_email(db, day)}
        db.query(User).filter(User.id == uid).one().is_active = False
        db.commit()
        assert uid not in {u.id for u in users_to_email(db, day)}
    finally:
        db.close()


def test_manage_user_script_changes_role_and_state(capsys):
    import importlib.util
    from pathlib import Path

    path = Path(__file__).resolve().parent.parent / "scripts" / "manage_user.py"
    spec = importlib.util.spec_from_file_location("manage_user", path)
    manage_user = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(manage_user)

    uid, h, email, _ = _account()
    assert manage_user.main([email, "--role", "admin", "--disable"]) == 0
    assert f"role=admin active=False" in capsys.readouterr().out
    assert client.get("/auth/me", headers=h).status_code == 401

    assert manage_user.main([email, "--enable"]) == 0
    assert client.get("/auth/me", headers=h).json()["role"] == "admin"

    assert manage_user.main([email, "--show", "--role", "user"]) == 0   # --show changes nothing
    assert client.get("/auth/me", headers=h).json()["role"] == "admin"

    assert manage_user.main([f"missing{uuid.uuid4().hex[:8]}@gmail.com", "--disable"]) == 1


# ---------- timestamps ----------

def test_no_model_uses_a_timezone_less_datetime_column():
    columns = [(t.name, c.name, c.type) for t in Base.metadata.tables.values() for c in t.columns
               if isinstance(c.type, (DateTime, UTCDateTime))]
    assert len(columns) == 15
    assert all(isinstance(kind, UTCDateTime) for _, _, kind in columns), columns


def _roundtrip(value):
    uid, _, _, _ = _account()
    db = SessionLocal()
    try:
        session = MockSession(user_id=uid, kind="test", role="Backend Engineer", status="submitted",
                              time_limit_seconds=60, started_at=value, deadline_at=value)
        db.add(session)
        db.commit()
        session_id = session.id
    finally:
        db.close()
    db = SessionLocal()
    try:
        return db.query(MockSession).filter(MockSession.id == session_id).one().started_at
    finally:
        db.close()


def test_timestamps_come_back_as_aware_utc():
    moment = datetime(2026, 3, 4, 5, 6, 7, 890000, tzinfo=timezone.utc)
    stored = _roundtrip(moment)
    assert stored == moment and stored.tzinfo is not None and stored.utcoffset() == timedelta(0)


def test_a_timestamp_given_in_another_zone_is_the_same_instant_in_utc():
    india = timezone(timedelta(hours=5, minutes=30))
    stored = _roundtrip(datetime(2026, 3, 4, 10, 36, 7, tzinfo=india))
    assert stored == datetime(2026, 3, 4, 5, 6, 7, tzinfo=timezone.utc)
    assert stored.utcoffset() == timedelta(0) and stored.hour == 5


def test_a_naive_timestamp_is_taken_as_utc():
    stored = _roundtrip(datetime(2026, 3, 4, 5, 6, 7))
    assert stored == datetime(2026, 3, 4, 5, 6, 7, tzinfo=timezone.utc)


def test_utc_datetime_rejects_things_that_are_not_datetimes():
    with pytest.raises(TypeError):
        UTCDateTime().process_bind_param("2026-01-01", None)
    assert UTCDateTime().process_bind_param(None, None) is None
    assert UTCDateTime().process_result_value(None, None) is None


def test_sqlite_stores_the_utc_wall_clock_time(tmp_path):
    path = tmp_path / "t.db"
    engine = create_engine(f"sqlite:///{path.as_posix()}")
    Base.metadata.create_all(engine)
    india = timezone(timedelta(hours=5, minutes=30))
    with Session(engine) as db:
        db.add(User(name="Tz", email="tz@gmail.com", created_at=datetime(2026, 3, 4, 10, 36, 7, tzinfo=india)))
        db.commit()
    engine.dispose()
    conn = sqlite3.connect(path)
    assert conn.execute("SELECT created_at FROM users").fetchone()[0].startswith("2026-03-04 05:06:07")
    conn.close()


def test_api_timestamps_carry_a_utc_offset():
    uid, h, _, body = _account()
    created = datetime.fromisoformat(body["user"]["created_at"].replace("Z", "+00:00"))
    assert created.utcoffset() == timedelta(0)
    assert abs((datetime.now(timezone.utc) - created).total_seconds()) < 120

    mock = client.post("/mock/sessions", json={"kind": "test", "role": "Backend Engineer"}, headers=h).json()
    deadline = datetime.fromisoformat(mock["deadline_at"])
    assert mock["deadline_at"].endswith("+00:00"), "unchanged format for the mock exam timer"
    remaining = (deadline - datetime.now(timezone.utc)).total_seconds()
    assert abs(remaining - mock["time_limit_seconds"]) < 120
    assert abs(mock["remaining_seconds"] - mock["time_limit_seconds"]) <= 5
    listed = client.get("/mock/sessions", headers=h).json()
    assert str(listed).count("+00:00") >= 1
    client.post(f"/mock/sessions/{mock['id']}/submit", headers=h)

    client.post("/interview/sessions", json={"role": "Backend Engineer"}, headers=h)
    interview = client.get("/interview/sessions", headers=h).json()[0]
    assert datetime.fromisoformat(interview["started_at"]).utcoffset() == timedelta(0)

    timeline = client.get("/profile", headers=h).json()
    assert "+00:00" in str(timeline) or "Z" in str(timeline)


# ---------- the same on PostgreSQL ----------

def test_email_lookup_does_not_depend_on_letter_case():
    """PostgreSQL compares text case-sensitively. The app lowercases before it stores or looks up."""
    local = f"Mixed{uuid.uuid4().hex[:10]}"
    uid, _, _, body = _account(email=f"{local}@Gmail.com")
    assert body["user"]["email"] == f"{local.lower()}@gmail.com"
    for variant in (f"{local.upper()}@GMAIL.COM", f"{local.lower()}@gmail.com", f"  {local}@gmail.com "):
        assert _login(variant).json()["user"]["id"] == uid
    again = client.post("/auth/register", json={"name": "Role Tester", "email": f"{local.upper()}@gmail.com", "password": PASSWORD})
    assert again.status_code == 409


def test_json_columns_round_trip_nested_data_in_order():
    uid, _, _, _ = _account()
    questions = [{"id": "q2", "options": ["b", "a"], "meta": {"z": 1, "a": [1, 2, {"deep": None}]}}, {"id": "q1"}]
    answers = {"q2": 1, "q1": "text with 'quotes' and é and 中"}
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        row = MockSession(user_id=uid, kind="test", role="Backend Engineer", status="submitted", time_limit_seconds=60,
                          started_at=now, deadline_at=now, questions=questions, answers=answers, violations=[])
        db.add(row)
        db.commit()
        row_id = row.id
    finally:
        db.close()
    db = SessionLocal()
    try:
        row = db.query(MockSession).filter(MockSession.id == row_id).one()
        assert row.questions == questions and row.answers == answers and row.violations == []
        assert list(row.answers) == ["q2", "q1"], "key order is kept (JSON, not JSONB)"
        assert row.result is None
    finally:
        db.close()


def test_every_table_can_be_created_on_postgresql():
    """Compiles the DDL for the PostgreSQL dialect. No server involved."""
    dialect = postgresql.dialect()
    ddl = {name: str(CreateTable(table).compile(dialect=dialect)) for name, table in Base.metadata.tables.items()}
    assert len(ddl) == 14
    everything = "\n".join(ddl.values())
    assert "TIMESTAMP WITH TIME ZONE" in everything and "TIMESTAMP WITHOUT TIME ZONE" not in everything
    assert "DATETIME" not in everything
    assert "role VARCHAR(20) DEFAULT 'user' NOT NULL" in ddl["users"]
    assert "is_active BOOLEAN DEFAULT true NOT NULL" in ddl["users"]
    assert "CONSTRAINT ck_users_role CHECK (role IN ('user', 'admin'))" in ddl["users"]
    assert "details JSON" in ddl["activity_logs"] and "ON DELETE SET NULL" in ddl["activity_logs"]
    assert "questions JSON" in ddl["mock_sessions"]


def test_the_queries_the_app_runs_compile_for_postgresql():
    dialect = postgresql.dialect()

    def sql(statement):
        return str(statement.compile(dialect=dialect))

    assert "IS true" in sql(select(PlanTask).where(PlanTask.done.is_(True)))
    assert "IS true" in sql(select(User).where(User.is_active.is_(True)))
    assert "day >= " in sql(select(DailyAttempt).where(DailyAttempt.day >= "2026-01-01"))
    assert "ORDER BY mock_sessions.started_at DESC" in sql(select(MockSession).order_by(MockSession.started_at.desc()))
    combined = sql(select(Submission).where(Submission.user_id == 1, Submission.status == "processed",
                                            Submission.content_hash == "abc"))
    assert "submissions.status = " in combined and "LIKE" not in combined
