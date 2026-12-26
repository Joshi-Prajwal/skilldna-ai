"""The public demo account: off unless asked for, read-only everywhere, and never an admin."""
import dataclasses
import importlib.util
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.config import load_settings
from app.database import Base, SessionLocal
from app.main import app
from app.models.db_models import User
from app.routers import auth as auth_router
from app.services import admin as admin_service
from app.services.demo import DEMO_EMAIL, DEMO_READ_ONLY, DEMO_SAFE_POSTS, _clear, demo_user, seed_demo

client = TestClient(app)
BACKEND = Path(__file__).resolve().parent.parent
WRITES = {"POST", "PUT", "PATCH", "DELETE"}
# Routes that write nothing for a signed-in user: they create a session, or answer 410.
NOT_ABOUT_THE_CALLER = {"/auth/register", "/auth/login", "/auth/demo", "/users"}


def _switch(monkeypatch, on):
    monkeypatch.setattr(auth_router, "settings", dataclasses.replace(auth_router.settings, demo_mode=on))


def _remove():
    with SessionLocal() as db:
        user = demo_user(db)
        if user:
            _clear(db, user.id)
            db.delete(user)
            db.commit()


def _seed():
    with SessionLocal() as db:
        return seed_demo(db).id


def _counts():
    with SessionLocal() as db:
        return {t.name: db.execute(select(func.count()).select_from(t)).scalar() for t in Base.metadata.sorted_tables}


@pytest.fixture(autouse=True)
def _no_demo_left_behind():
    _remove()
    yield
    _remove()


@pytest.fixture
def demo(monkeypatch):
    """Demo mode on and seeded. Returns (user id, sign-in header)."""
    _switch(monkeypatch, True)
    user_id = _seed()
    body = client.post("/auth/demo").json()
    return user_id, {"Authorization": f"Bearer {body['token']}"}


def test_demo_mode_is_off_unless_set():
    assert load_settings({}).demo_mode is False
    assert load_settings({"DEMO_MODE": "1"}).demo_mode is True


def test_off_means_no_sign_in_even_when_seeded(monkeypatch):
    _switch(monkeypatch, False)
    _seed()
    assert client.get("/auth/demo").json() == {"enabled": False}
    assert client.post("/auth/demo").status_code == 404


def test_switching_off_ends_demo_sessions(demo, monkeypatch):
    _, headers = demo
    assert client.get("/auth/me", headers=headers).status_code == 200
    _switch(monkeypatch, False)
    assert client.get("/auth/me", headers=headers).status_code == 401


def test_not_seeded_says_so(monkeypatch):
    _switch(monkeypatch, True)
    r = client.post("/auth/demo")
    assert r.status_code == 503
    assert "not set up" in r.json()["detail"]


def test_signs_in_an_ordinary_user_marked_as_demo(demo):
    user_id, headers = demo
    me = client.get("/auth/me", headers=headers).json()
    assert (me["id"], me["email"], me["role"], me["is_demo"]) == (user_id, DEMO_EMAIL, "user", True)


def test_the_address_cannot_be_registered_or_used_with_a_password(demo):
    body = {"name": "Devi Sample", "email": DEMO_EMAIL, "password": "TestPass123!"}
    assert client.post("/auth/register", json=body).status_code == 400
    assert client.post("/auth/login", json={"email": DEMO_EMAIL, "password": "TestPass123!"}).status_code == 400


def test_seed_is_idempotent(monkeypatch):
    first = _seed()
    counts = _counts()
    assert _seed() == first
    assert _counts() == counts


def test_the_pages_have_something_to_show(demo):
    user_id, headers = demo
    get = lambda path: client.get(path, headers=headers).json()
    report = get(f"/report/{user_id}")
    assert 30 <= report["overall_score"] <= 90
    assert all(report["source_scores"][source] > 0 for source in ("resume", "github", "linkedin", "certificate"))
    assert any(len(s["sources"]) >= 3 for s in report["all_scores"])
    assert get("/plan?role=Backend%20Engineer")["progress"]["done"] >= 1
    assert len(get("/plan/history")) == 5
    assert get("/daily/history")["streak"] >= 1
    assert get("/daily/today?role=Backend%20Engineer")["answered"] is False
    mocks = get("/mock/sessions")
    assert len(mocks) == 2 and all(m["score"] is not None for m in mocks)


def _write_routes():
    for route in app.routes:
        if isinstance(route, APIRoute):
            for method in route.methods & WRITES:
                yield method, route.path


def test_every_write_route_is_refused(demo):
    user_id, headers = demo
    values = {"user_id": str(user_id), "session_id": "1", "index": "0", "task_key": "python:task1"}
    before = _counts()
    checked = 0
    for method, template in _write_routes():
        if template in NOT_ABOUT_THE_CALLER or template in DEMO_SAFE_POSTS:
            continue
        path = re.sub(r"\{(\w+)\}", lambda m: values[m.group(1)], template)
        r = client.request(method, path, headers=headers)
        assert r.status_code == 403, f"{method} {template} answered {r.status_code}: {r.text}"
        assert r.json()["detail"] == DEMO_READ_ONLY, f"{method} {template}"
        checked += 1
    assert checked >= 18  # uploads, deletes, profile, plan, practice and admin
    assert _counts() == before


def test_the_helper_still_answers_and_stores_nothing(demo):
    _, headers = demo
    before = _counts()
    assert client.post("/assistant/chat", headers=headers, json={"message": "How is the score worked out?"}).status_code == 200
    assert client.post("/assistant/action", headers=headers, json={"action": "next"}).status_code == 200
    assert _counts() == before


def test_looking_around_changes_nothing(demo):
    user_id, headers = demo
    before = _counts()
    values = {"user_id": str(user_id), "session_id": "1", "index": "0"}
    for route in app.routes:
        if isinstance(route, APIRoute) and "GET" in route.methods:
            path = re.sub(r"\{(\w+)\}", lambda m: values[m.group(1)], route.path)
            query = {"role": "Backend Engineer"} if path.startswith(("/plan", "/daily")) else None
            assert client.get(path, headers=headers, params=query).status_code < 500, route.path
    assert _counts() == before


def test_never_becomes_an_admin_by_any_road(demo, monkeypatch):
    user_id, headers = demo
    listed = dataclasses.replace(admin_service.settings, admin_emails=(DEMO_EMAIL,))
    monkeypatch.setattr(admin_service, "settings", listed)
    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert admin_service.promote_if_listed(db, user) is False
        admin = User(id=10**9, role="admin")
        with pytest.raises(admin_service.AdminRuleError):
            admin_service.update_user(db, admin, user, role="admin", is_active=None)
    spec = importlib.util.spec_from_file_location("manage_user", BACKEND / "scripts" / "manage_user.py")
    manage = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(manage)
    assert manage.main([DEMO_EMAIL, "--role", "admin"]) == 2
    assert client.get("/admin/users", headers=headers).status_code == 403


def test_a_demo_row_forced_to_admin_gets_nothing_and_seeding_repairs_it(demo):
    user_id, headers = demo
    with SessionLocal() as db:
        db.get(User, user_id).role = "admin"
        db.commit()
    assert client.get("/admin/users", headers=headers).status_code == 403
    assert client.post("/auth/demo").status_code == 403
    _seed()
    assert client.get("/auth/me", headers=headers).json()["role"] == "user"


def test_a_disabled_demo_stays_disabled_after_seeding(demo):
    user_id, _ = demo
    with SessionLocal() as db:
        db.get(User, user_id).is_active = False
        db.commit()
    _seed()
    assert client.post("/auth/demo").status_code == 403


def test_the_endpoint_is_rate_limited(demo, rate_limits):
    rate_limits.limits["demo"] = 2
    assert [client.post("/auth/demo").status_code for _ in range(3)] == [200, 200, 429]


def test_the_seed_script_prints_nothing_secret(monkeypatch, capsys):
    spec = importlib.util.spec_from_file_location("seed_demo_script", BACKEND / "scripts" / "seed_demo.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    assert script.main(["--only-if-enabled"]) == 0
    with SessionLocal() as db:
        assert demo_user(db) is None
    assert script.main([]) == 0
    out = capsys.readouterr().out
    assert "Demo account ready" in out
    assert not re.search(r"password|token|secret|://", out, re.I)


def test_signing_in_refills_data_that_has_aged(demo):
    with SessionLocal() as db:
        seed_demo(db, datetime.now(timezone.utc) - timedelta(days=10))
    counts = _counts()
    token = client.post("/auth/demo").json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/daily/history", headers=headers).json()["streak"] >= 1
    assert _counts() == counts  # refilled, not added to
