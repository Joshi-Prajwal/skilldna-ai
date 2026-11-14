"""Administration module: the score-leak fix, permissions, statistics, user management,
document and activity monitoring, ADMIN_EMAILS bootstrap, and the safety rules."""
import hashlib
import importlib.util
import io
import json
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import load_settings
from app.database import Base, SessionLocal
from app.main import app
from app.models.db_models import (
    ActivityLog, AnswerFingerprint, DailyAttempt, ExtractedSkill, InterviewSession, MockSession,
    PhaseAttempt, PlanBaseline, PlanSnapshot, PlanTask, ReminderSetting, SkillScore, Submission, User,
)
from app.services import activity
from app.services import admin as admin_service
from app.services.admin import AdminRuleError, ensure_admin_remains, platform_stats
from app.services.scoring_engine import SkillResult, compute_scores_for_user, overall_score, score_evidence
from app.services.upload_guard import UPLOAD_DIR

client = TestClient(app)
BACKEND = Path(__file__).resolve().parent.parent
PASSWORD = "TestPass123!"
NAME = "Tarun Example"
ADMIN_GETS = ["/admin/stats", "/admin/users", "/admin/submissions", "/admin/activity"]


def _account(name=NAME, email=None):
    email = email or f"adm{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}, body["user"]["email"]


def _set(user_id, **fields):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).one()
        for key, value in fields.items():
            setattr(user, key, value)
        db.commit()
    finally:
        db.close()


def _admin():
    uid, headers, email = _account(name="Admin Person")
    _set(uid, role="admin")
    return uid, headers, email


def _get_user(user_id):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        return None if user is None else {"role": user.role, "is_active": user.is_active}
    finally:
        db.close()


def _activity(user_id, action):
    db = SessionLocal()
    try:
        return [{"details": r.details, "ip": r.ip} for r in db.query(ActivityLog).filter(
            ActivityLog.user_id == user_id, ActivityLog.action == action).order_by(ActivityLog.id)]
    finally:
        db.close()


def _pdf(lines):
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for i, line in enumerate(lines):
        c.drawString(50, 800 - 22 * i, line)
    c.save()
    return buf.getvalue()


def _upload_resume(uid, headers, extra=""):
    data = _pdf([NAME, "Skills", "Python, Docker, React", f"Note {extra or uuid.uuid4().hex}"])
    r = client.post(f"/resume/upload/{uid}", headers=headers, files={"file": ("cv.pdf", data, "application/pdf")})
    assert r.status_code == 200 and r.json()["status"] == "processed", r.text
    return r.json()["id"], data


def _skill_score_rows():
    db = SessionLocal()
    try:
        return db.query(SkillScore).count()
    finally:
        db.close()


# ====================== 0. the score leak ======================

def test_scoring_is_pure_and_matches_the_documented_formula():
    rows = [("python", "Programming Language", 0.5, "resume"), ("python", "Programming Language", 0.5, "github"),
            ("docker", "Cloud/DevOps", 0.8, "certificate")]
    results = score_evidence(rows, user_id=7)
    assert results == [
        SkillResult("python", "Programming Language", 75.0, ["github", "resume"], 7),
        SkillResult("docker", "Cloud/DevOps", 80.0, ["certificate"], 7)]
    # resume 75 * 30% + github 75 * 30% + certificate 80 * 15%
    assert overall_score(results) == 57.0
    assert score_evidence([]) == [] and overall_score([]) == 0.0


def test_computing_scores_leaves_nothing_on_the_session():
    uid, headers, _ = _account()
    _upload_resume(uid, headers)
    db = SessionLocal()
    try:
        scores = compute_scores_for_user(db, uid)
        assert scores and all(isinstance(s, SkillResult) for s in scores)
        assert not db.new and not db.dirty, "nothing may be queued for saving"
        db.commit()
        assert db.query(SkillScore).filter(SkillScore.user_id == uid).count() == 0
    finally:
        db.close()


def test_report_reads_and_every_other_page_no_longer_add_skill_score_rows():
    uid, headers, _ = _account()
    _upload_resume(uid, headers)
    before = _skill_score_rows()

    for _ in range(3):
        assert client.get(f"/report/{uid}", headers=headers).status_code == 200
    # These pages build the report and then commit something in the same request, which is
    # exactly what used to save the score objects.
    role = client.get("/mock/roles").json()["roles"][0]
    plan = client.get("/plan", params={"role": role}, headers=headers)
    assert plan.status_code == 200
    assert client.get("/plan/history", headers=headers).status_code == 200
    assert client.get("/profile", headers=headers).status_code == 200
    assert client.get("/profile/recommendations", headers=headers).status_code == 200
    assert client.get("/profile/export", headers=headers).status_code == 200
    assert client.put("/profile/target-role", json={"role": role}, headers=headers).status_code == 200
    today = client.get("/daily/today", params={"role": role}, headers=headers)
    assert today.status_code == 200
    client.post("/daily/answer", json={"answer_index": 0, "role": role}, headers=headers)
    client.post("/assistant/chat", json={"message": "What should I do next?"}, headers=headers)
    client.post("/assistant/action", json={"action": "progress"}, headers=headers)

    assert _skill_score_rows() == before, "viewing pages must not write skill_scores rows"


def test_report_response_is_unchanged_by_the_fix():
    uid, headers, _ = _account()
    _upload_resume(uid, headers)
    report = client.get(f"/report/{uid}", headers=headers).json()
    assert set(report) == {"user_id", "overall_score", "tier", "source_scores", "strengths", "gaps",
                           "all_scores", "recommendations"}
    assert report["user_id"] == uid and report["overall_score"] > 0 and report["all_scores"]
    for item in report["all_scores"] + report["strengths"] + report["gaps"]:
        assert set(item) == {"skill_name", "display_name", "category", "score", "sources"}  # display_name was added
        assert item["skill_name"] == item["skill_name"].lower(), "the matching key is unchanged"
        assert item["sources"] == ["resume"]
    assert set(report["source_scores"]) == {"resume", "github", "linkedin", "certificate"}
    assert report["overall_score"] == round(sum(report["source_scores"].values()), 1)


def test_existing_skill_score_rows_are_left_alone():
    uid, headers, _ = _account()
    db = SessionLocal()
    try:
        db.add(SkillScore(user_id=uid, skill_name="legacy-row", category=None, score=12.3, sources=["resume"]))
        db.commit()
    finally:
        db.close()
    _upload_resume(uid, headers)
    report = client.get(f"/report/{uid}", headers=headers).json()
    assert "legacy-row" not in [s["skill_name"] for s in report["all_scores"]], "the table is not read"
    db = SessionLocal()
    try:
        assert db.query(SkillScore).filter(SkillScore.user_id == uid, SkillScore.skill_name == "legacy-row").count() == 1
    finally:
        db.close()


# ====================== permissions ======================

def _admin_routes():
    routes = []
    for route in app.routes:
        path = getattr(route, "path", "")
        if path.startswith("/admin"):
            for method in sorted(getattr(route, "methods", set()) - {"HEAD", "OPTIONS"}):
                routes.append((method, path.replace("{user_id}", "1")))
    return sorted(routes)


def test_the_admin_api_has_exactly_the_expected_routes():
    assert _admin_routes() == [
        ("DELETE", "/admin/users/1"), ("GET", "/admin/activity"), ("GET", "/admin/stats"),
        ("GET", "/admin/submissions"), ("GET", "/admin/users"), ("PATCH", "/admin/users/1")]


@pytest.mark.parametrize("method,path", _admin_routes())
def test_every_admin_route_is_401_without_a_sign_in_and_403_for_a_normal_user(method, path):
    body = {"json": {"role": "admin"}} if method == "PATCH" else {}
    assert client.request(method, path, **body).status_code == 401
    assert client.request(method, path, headers={"Authorization": "Bearer not-a-token"}, **body).status_code == 401
    _, user_headers, _ = _account()
    forbidden = client.request(method, path, headers=user_headers, **body)
    assert forbidden.status_code == 403
    assert forbidden.json() == {"detail": "Administrator access required"}


@pytest.mark.parametrize("path", ADMIN_GETS)
def test_admins_can_read_and_disabled_or_demoted_admins_cannot(path):
    admin_id, headers, _ = _admin()
    assert client.get(path, headers=headers).status_code == 200
    _set(admin_id, is_active=False)
    assert client.get(path, headers=headers).status_code == 401
    _set(admin_id, is_active=True, role="user")
    assert client.get(path, headers=headers).status_code == 403


def test_a_normal_user_cannot_promote_themselves_or_delete_others():
    uid, headers, _ = _account()
    other, _, _ = _account()
    assert client.patch(f"/admin/users/{uid}", json={"role": "admin"}, headers=headers).status_code == 403
    assert client.delete(f"/admin/users/{other}", headers=headers).status_code == 403
    assert _get_user(uid) == {"role": "user", "is_active": True} and _get_user(other) is not None


# ====================== statistics ======================

@pytest.fixture
def private_db(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'admin.db').as_posix()}")
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    db = factory()
    yield db, factory
    db.close()
    engine.dispose()


def _user(db, name, days_ago=0, **fields):
    email = f"{name.lower().replace(' ', '')}{uuid.uuid4().hex[:6]}@gmail.com"
    user = User(name=name, email=email, email_canonical=email,
                created_at=datetime.now(timezone.utc) - timedelta(days=days_ago), **fields)
    db.add(user)
    db.commit()
    return user


def _submission(db, user, source, status, skills=()):
    sub = Submission(user_id=user.id, source_type=source, status=status, original_filename=f"{source}.pdf",
                     raw_text="SECRET DOCUMENT TEXT")
    db.add(sub)
    db.commit()
    for name, confidence in skills:
        db.add(ExtractedSkill(submission_id=sub.id, skill_name=name, category="Programming Language", confidence=confidence))
    db.commit()
    return sub


def test_statistics_on_known_data(private_db):
    db, _ = private_db
    ann = _user(db, "Ann", days_ago=0, role="admin")
    bob = _user(db, "Bob", days_ago=1)
    cy = _user(db, "Cy", days_ago=40, is_active=False)
    _submission(db, ann, "resume", "processed", [("python", 0.5), ("sql", 0.2)])
    _submission(db, ann, "github", "processed", [("python", 0.5)])
    _submission(db, bob, "certificate", "processed", [("docker", 1.0)])
    _submission(db, bob, "resume", "failed")
    _submission(db, cy, "linkedin", "name_mismatch", [("python", 0.9)])   # not counted: wrong name
    _submission(db, cy, "resume", "superseded", [("java", 0.9)])           # not counted: replaced
    # The stale table must not influence anything.
    db.add(SkillScore(user_id=cy.id, skill_name="cobol", score=99.0, sources=["resume"]))
    db.commit()

    stats = platform_stats(db)

    assert stats["users"] == {"total": 3, "active": 2, "disabled": 1, "admins": 1, "new_last_30_days": 2}
    days = stats["new_users_per_day"]
    today = datetime.now(timezone.utc).date()
    assert len(days) == 30 and days[-1] == {"date": today.isoformat(), "count": 1}
    assert days[-2] == {"date": (today - timedelta(days=1)).isoformat(), "count": 1}
    assert days[0]["date"] == (today - timedelta(days=29)).isoformat()
    assert sum(d["count"] for d in days) == 2 and all(d["count"] == 0 for d in days[:-2]), "zero-filled"

    # Ann: python 75 (two sources), sql 20. resume avg (75+20)/2 * 30% + github 75 * 30% = 36.75 -> 36.8
    # Bob: docker 100 from a certificate * 15% = 15.0
    assert stats["assessments_completed"] == 2
    assert stats["average_score"] == round((36.8 + 15.0) / 2, 1)
    assert [(b["label"], b["min"], b["max"], b["count"]) for b in stats["score_distribution"]] == [
        ("Early-stage", 0, 39, 2), ("Developing", 40, 59, 0), ("Solid", 60, 74, 0),
        ("Strong", 75, 89, 0), ("Expert-verified", 90, 100, 0)]
    assert stats["top_skills"] == [
        {"skill": "docker", "users": 1, "average_score": 100.0},
        {"skill": "python", "users": 1, "average_score": 75.0},
        {"skill": "sql", "users": 1, "average_score": 20.0}]
    assert "cobol" not in json.dumps(stats) and "java" not in json.dumps(stats)

    assert stats["submissions"]["total"] == 6
    assert stats["submissions"]["by_source"] == {"resume": 3, "github": 1, "linkedin": 1, "certificate": 1}
    assert stats["submissions"]["by_status"] == {"processed": 3, "name_mismatch": 1, "name_unverified": 0,
                                                 "failed": 1, "superseded": 1}
    assert stats["practice"] == {"mock_sessions_finished": 0, "interviews_finished": 0}
    assert "SECRET DOCUMENT TEXT" not in json.dumps(stats)


def test_statistics_on_an_empty_platform(private_db):
    db, _ = private_db
    stats = platform_stats(db)
    assert stats["users"]["total"] == 0 and stats["assessments_completed"] == 0 and stats["average_score"] == 0.0
    assert len(stats["new_users_per_day"]) == 30 and stats["top_skills"] == []
    assert stats["submissions"]["by_status"] == {"processed": 0, "name_mismatch": 0, "name_unverified": 0, "failed": 0}
    assert sum(b["count"] for b in stats["score_distribution"]) == 0


def test_top_skills_is_capped_at_fifteen_and_ranked_by_users(private_db):
    db, _ = private_db
    users = [_user(db, f"U{i}") for i in range(3)]
    for i, user in enumerate(users):
        skills = [("everyone", 0.5)] + [(f"skill{n:02d}", 0.5) for n in range(20)] if i == 0 else [("everyone", 0.5)]
        _submission(db, user, "resume", "processed", skills)
    top = platform_stats(db)["top_skills"]
    assert len(top) == 15 and top[0] == {"skill": "everyone", "users": 3, "average_score": 50.0}


def test_stats_endpoint_shape_and_it_counts_new_users():
    _, headers, _ = _admin()
    before = client.get("/admin/stats", headers=headers).json()
    assert set(before) == {"generated_at", "users", "new_users_per_day", "assessments_completed", "average_score",
                           "score_distribution", "top_skills", "submissions", "practice"}
    uid, user_headers, _ = _account()
    _upload_resume(uid, user_headers)
    after = client.get("/admin/stats", headers=headers).json()
    assert after["users"]["total"] == before["users"]["total"] + 1
    assert after["new_users_per_day"][-1]["count"] == before["new_users_per_day"][-1]["count"] + 1
    assert after["assessments_completed"] == before["assessments_completed"] + 1
    assert after["submissions"]["by_source"]["resume"] == before["submissions"]["by_source"]["resume"] + 1
    assert len(after["top_skills"]) <= 15 and 0 <= after["average_score"] <= 100


# ====================== users ======================

def test_user_list_search_pagination_and_sort():
    _, headers, _ = _admin()
    token = "Zq" + "".join(chr(ord("a") + int(c, 16)) for c in uuid.uuid4().hex[:10])  # names allow letters only
    ids = [_account(name=f"{token} {suffix}")[0] for suffix in ("Charlie", "Alpha", "Bravo")]

    found = client.get("/admin/users", params={"search": token.upper()}, headers=headers).json()
    assert found["total"] == 3 and found["page"] == 1 and found["pages"] == 1 and found["page_size"] == 20
    assert {u["id"] for u in found["items"]} == set(ids)
    assert [u["id"] for u in found["items"]] == sorted(ids, reverse=True), "newest first by default"

    by_name = client.get("/admin/users", params={"search": token, "sort": "name", "order": "asc"}, headers=headers).json()
    assert [u["name"].split()[-1] for u in by_name["items"]] == ["Alpha", "Bravo", "Charlie"]

    first = client.get("/admin/users", params={"search": token, "sort": "name", "order": "asc", "page_size": 2}, headers=headers).json()
    second = client.get("/admin/users", params={"search": token, "sort": "name", "order": "asc", "page_size": 2, "page": 2}, headers=headers).json()
    assert (first["total"], first["pages"], len(first["items"])) == (3, 2, 2)
    assert [u["name"].split()[-1] for u in second["items"]] == ["Charlie"]
    beyond = client.get("/admin/users", params={"search": token, "page": 9}, headers=headers).json()
    assert beyond["items"] == [] and beyond["total"] == 3


def test_user_list_searches_email_and_treats_wildcards_literally():
    _, headers, _ = _admin()
    uid, _, email = _account()
    by_email = client.get("/admin/users", params={"search": email.split("@")[0][3:]}, headers=headers).json()
    assert [u["id"] for u in by_email["items"]] == [uid]
    assert client.get("/admin/users", params={"search": "%"}, headers=headers).json()["total"] == 0
    assert client.get("/admin/users", params={"search": "no-such-person-" + uuid.uuid4().hex}, headers=headers).json() == {
        "items": [], "total": 0, "page": 1, "page_size": 20, "pages": 1}


def test_user_rows_carry_useful_fields_and_no_secrets():
    _, headers, _ = _admin()
    uid, user_headers, email = _account()
    _upload_resume(uid, user_headers)
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    row = client.get("/admin/users", params={"search": email}, headers=headers).json()["items"][0]
    assert set(row) == {"id", "name", "email", "role", "is_active", "created_at", "submissions", "last_login_at"}
    assert row["submissions"] == 1 and row["role"] == "user" and row["is_active"] is True
    assert datetime.fromisoformat(row["last_login_at"].replace("Z", "+00:00")).utcoffset() == timedelta(0)
    # Registering signs you in, so a brand-new account already has a last sign-in.
    fresh = client.get("/admin/users", params={"search": _account()[2]}, headers=headers).json()["items"][0]
    assert fresh["last_login_at"] is not None
    assert abs((datetime.fromisoformat(fresh["last_login_at"].replace("Z", "+00:00"))
                - datetime.fromisoformat(fresh["created_at"].replace("Z", "+00:00"))).total_seconds()) < 5


@pytest.mark.parametrize("params", [{"page": 0}, {"page_size": 0}, {"page_size": 101}, {"sort": "hashed_password"}, {"order": "sideways"}])
def test_user_list_rejects_bad_paging_and_sorting(params):
    _, headers, _ = _admin()
    assert client.get("/admin/users", params=params, headers=headers).status_code == 422


def test_admin_can_deactivate_reactivate_promote_and_demote():
    admin_id, headers, _ = _admin()
    uid, user_headers, email = _account()

    off = client.patch(f"/admin/users/{uid}", json={"is_active": False}, headers=headers)
    assert off.status_code == 200 and off.json()["is_active"] is False and off.json()["id"] == uid
    assert client.get("/auth/me", headers=user_headers).status_code == 401, "their token stops working at once"
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 403

    on = client.patch(f"/admin/users/{uid}", json={"is_active": True}, headers=headers)
    assert on.json()["is_active"] is True and client.get("/auth/me", headers=user_headers).status_code == 200

    up = client.patch(f"/admin/users/{uid}", json={"role": "admin"}, headers=headers)
    assert up.json()["role"] == "admin" and client.get("/admin/stats", headers=user_headers).status_code == 200
    down = client.patch(f"/admin/users/{uid}", json={"role": "user"}, headers=headers)
    assert down.json()["role"] == "user" and client.get("/admin/stats", headers=user_headers).status_code == 403

    both = client.patch(f"/admin/users/{uid}", json={"role": "admin", "is_active": False}, headers=headers)
    assert (both.json()["role"], both.json()["is_active"]) == ("admin", False)

    logged = _activity(admin_id, activity.ADMIN_USER_UPDATE)
    assert [entry["details"]["changes"] for entry in logged] == [
        {"is_active": {"from": True, "to": False}},
        {"is_active": {"from": False, "to": True}},
        {"role": {"from": "user", "to": "admin"}},
        {"role": {"from": "admin", "to": "user"}},
        {"role": {"from": "user", "to": "admin"}, "is_active": {"from": True, "to": False}}]
    assert all(entry["details"]["target_user_id"] == uid and entry["ip"] == "testclient" for entry in logged)


def test_update_validation():
    admin_id, headers, _ = _admin()
    uid, _, _ = _account()
    assert client.patch(f"/admin/users/{uid}", json={}, headers=headers).status_code == 400
    assert client.patch(f"/admin/users/{uid}", json={"role": "root"}, headers=headers).status_code == 422
    assert client.patch("/admin/users/999999999", json={"role": "admin"}, headers=headers).status_code == 404
    assert client.delete("/admin/users/999999999", headers=headers).status_code == 404
    # asking for the state a user is already in changes nothing and logs nothing
    same = client.patch(f"/admin/users/{uid}", json={"role": "user", "is_active": True}, headers=headers)
    assert same.status_code == 200 and _activity(admin_id, activity.ADMIN_USER_UPDATE) == []


# ====================== safety rules ======================

def test_an_admin_cannot_demote_deactivate_or_delete_themselves():
    admin_id, headers, _ = _admin()
    for payload in ({"role": "user"}, {"is_active": False}, {"role": "user", "is_active": False}):
        r = client.patch(f"/admin/users/{admin_id}", json=payload, headers=headers)
        assert r.status_code == 409 and "your own" in r.json()["detail"]
    gone = client.delete(f"/admin/users/{admin_id}", headers=headers)
    assert gone.status_code == 409 and "your own" in gone.json()["detail"]

    assert _get_user(admin_id) == {"role": "admin", "is_active": True}
    assert client.get("/admin/stats", headers=headers).status_code == 200
    assert _activity(admin_id, activity.ADMIN_USER_UPDATE) == [] and _activity(admin_id, activity.DELETE) == []
    # confirming their own current state is harmless
    assert client.patch(f"/admin/users/{admin_id}", json={"role": "admin"}, headers=headers).status_code == 200


def test_the_last_active_admin_can_never_be_removed(private_db):
    db, _ = private_db
    only = _user(db, "Only Admin", role="admin")
    regular = _user(db, "Regular")

    for change in ({"role": "user"}, {"is_active": False}, {"deleting": True}):
        with pytest.raises(AdminRuleError, match="last active admin"):
            ensure_admin_remains(db, only, **change)
    ensure_admin_remains(db, only, role="admin", is_active=True)   # not a removal
    ensure_admin_remains(db, regular, deleting=True)                # not an admin at all

    # A disabled admin does not count as a remaining admin.
    _user(db, "Sleeping Admin", role="admin", is_active=False)
    with pytest.raises(AdminRuleError):
        ensure_admin_remains(db, only, deleting=True)

    # With a second active admin, each can be removed, but only while the other remains.
    second = _user(db, "Second Admin", role="admin")
    ensure_admin_remains(db, only, role="user")
    ensure_admin_remains(db, second, deleting=True)


def test_update_and_delete_enforce_the_last_admin_rule_even_if_the_caller_is_stale(private_db):
    """Two admins removing each other at the same moment: the second request still carries a
    valid admin check from before the first one landed."""
    db, _ = private_db
    last = _user(db, "Last Admin", role="admin")
    stale = _user(db, "Just Demoted")       # was an admin when their request began
    with pytest.raises(AdminRuleError, match="last active admin"):
        admin_service.update_user(db, stale, last, role="user", is_active=None)
    with pytest.raises(AdminRuleError, match="last active admin"):
        admin_service.update_user(db, stale, last, role=None, is_active=False)
    with pytest.raises(AdminRuleError, match="last active admin"):
        admin_service.delete_user(db, stale, last)
    db.rollback()
    db.refresh(last)
    assert (last.role, last.is_active) == ("admin", True)


def test_another_admin_can_be_demoted_or_deleted_while_one_remains():
    _, headers, _ = _admin()
    other_admin, other_headers, _ = _admin()
    assert client.patch(f"/admin/users/{other_admin}", json={"role": "user"}, headers=headers).status_code == 200
    assert client.get("/admin/stats", headers=other_headers).status_code == 403
    third_admin, _, _ = _admin()
    assert client.delete(f"/admin/users/{third_admin}", headers=headers).status_code == 200
    assert _get_user(third_admin) is None


def _load_manage_user():
    spec = importlib.util.spec_from_file_location("manage_user", BACKEND / "scripts" / "manage_user.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_manage_user_script_still_works_and_respects_the_last_admin_rule(private_db, monkeypatch, capsys):
    db, factory = private_db
    manage_user = _load_manage_user()
    monkeypatch.setattr(manage_user, "SessionLocal", factory)
    only = _user(db, "Only Admin", role="admin")
    regular = _user(db, "Regular")

    assert manage_user.main([regular.email, "--disable"]) == 0
    assert manage_user.main([regular.email, "--enable", "--role", "user"]) == 0

    assert manage_user.main([only.email, "--role", "user"]) == 2
    assert manage_user.main([only.email, "--disable"]) == 2
    assert "last active admin" in capsys.readouterr().err
    db.expire_all()
    assert (db.get(User, only.id).role, db.get(User, only.id).is_active) == ("admin", True)

    assert manage_user.main([regular.email, "--role", "admin"]) == 0     # now there are two
    assert manage_user.main([only.email, "--role", "user"]) == 0
    assert manage_user.main([regular.email, "--disable", "--force"]) == 0  # explicit override
    db.expire_all()
    assert db.get(User, regular.id).is_active is False


# ====================== deleting a user ======================

def _stored_file(submission_id):
    db = SessionLocal()
    try:
        row = db.query(Submission).filter(Submission.id == submission_id).one()
        return Path(UPLOAD_DIR) / row.stored_filename, row.size_bytes
    finally:
        db.close()


def test_uploads_record_their_stored_name_and_size():
    uid, headers, _ = _account()
    submission_id, data = _upload_resume(uid, headers)
    path, size = _stored_file(submission_id)
    assert path.is_file() and path.read_bytes() == data and size == len(data)
    cert = _pdf(["Certificate awarded to", NAME, "Docker"])
    result = client.post(f"/ocr/certificate/{uid}", headers=headers,
                         files=[("files", ("c.pdf", cert, "application/pdf"))]).json()[0]
    path, size = _stored_file(result["id"])
    assert path.is_file() and size == len(cert)


def _populate_everything(uid, headers):
    submission_id, _ = _upload_resume(uid, headers)
    role = client.get("/mock/roles").json()["roles"][0]
    client.get("/plan", params={"role": role}, headers=headers)
    session = client.post("/mock/sessions", json={"kind": "test", "role": role}, headers=headers).json()
    client.post(f"/mock/sessions/{session['id']}/submit", headers=headers)
    client.post("/interview/sessions", json={"role": "Backend Engineer"}, headers=headers)
    client.get("/daily/today", params={"role": role}, headers=headers)
    client.get(f"/report/{uid}", headers=headers)
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        db.add_all([
            PlanTask(user_id=uid, task_key=f"k-{uuid.uuid4().hex[:6]}", done=True),
            DailyAttempt(user_id=uid, day="2030-01-01", challenge_id="c1", skill="python", answer_index=0, correct=True),
            PhaseAttempt(user_id=uid, role=role, phase_index=0, score=80.0, passed=True),
            ReminderSetting(user_id=uid, email_opt_in=True),
            AnswerFingerprint(user_id=uid, fingerprint=uuid.uuid4().hex, source="interview"),
            SkillScore(user_id=uid, skill_name="old", score=1.0, sources=[]),
            PlanBaseline(user_id=uid, skill_key=f"sk-{uuid.uuid4().hex[:6]}", baseline_score=10.0),
            PlanSnapshot(user_id=uid, role=role, day="2030-01-01"),
        ])
        db.commit()
    finally:
        db.close()
    return submission_id


USER_TABLES = (Submission, SkillScore, MockSession, InterviewSession, AnswerFingerprint, PlanTask, PlanBaseline,
               PlanSnapshot, PhaseAttempt, DailyAttempt, ReminderSetting, ActivityLog)


def _row_counts(uid):
    db = SessionLocal()
    try:
        counts = {model.__tablename__: db.query(model).filter(model.user_id == uid).count() for model in USER_TABLES}
        counts["users"] = db.query(User).filter(User.id == uid).count()
        return counts
    finally:
        db.close()


def test_delete_removes_every_row_and_the_uploaded_files_and_logs_it():
    admin_id, headers, _ = _admin()
    uid, user_headers, email = _account()
    bystander, bystander_headers, _ = _account()
    submission_id = _populate_everything(uid, user_headers)
    bystander_submission, _ = _upload_resume(bystander, bystander_headers)

    victim_file, _ = _stored_file(submission_id)
    bystander_file, _ = _stored_file(bystander_submission)
    assert victim_file.is_file() and bystander_file.is_file()
    before = _row_counts(uid)
    assert all(count >= 1 for count in before.values()), before
    bystander_before = _row_counts(bystander)
    db = SessionLocal()
    try:
        skills_before = db.query(ExtractedSkill).filter(ExtractedSkill.submission_id == submission_id).count()
    finally:
        db.close()
    assert skills_before >= 1

    response = client.delete(f"/admin/users/{uid}", headers=headers)

    assert response.status_code == 200, response.text
    result = response.json()
    assert result["deleted_user_id"] == uid and result["files_removed"] == 1
    assert result["files_not_removed"] == 0 and result["older_files_not_located"] == 0
    assert result["rows_removed"]["users"] == 1 and result["rows_removed"]["extracted_skills"] == skills_before
    assert {k: v for k, v in result["rows_removed"].items() if k not in ("extracted_skills",)} == before

    assert all(count == 0 for count in _row_counts(uid).values()), _row_counts(uid)
    db = SessionLocal()
    try:
        assert db.query(ExtractedSkill).filter(ExtractedSkill.submission_id == submission_id).count() == 0
    finally:
        db.close()
    assert not victim_file.exists(), "their uploaded file is gone from disk"
    assert bystander_file.is_file() and _row_counts(bystander) == bystander_before, "nobody else is touched"

    assert client.get("/auth/me", headers=user_headers).status_code == 401
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 401
    assert client.delete(f"/admin/users/{uid}", headers=headers).status_code == 404

    logged = _activity(admin_id, activity.DELETE)
    assert len(logged) == 1 and logged[0]["details"]["target_user_id"] == uid
    assert logged[0]["details"]["files_removed"] == 1 and logged[0]["details"]["rows_removed"]["users"] == 1
    assert email not in json.dumps(logged[0]["details"]) and NAME not in json.dumps(logged[0]["details"])


def test_the_email_of_a_deleted_user_can_register_again():
    _, headers, _ = _admin()
    uid, _, email = _account()
    assert client.delete(f"/admin/users/{uid}", headers=headers).status_code == 200
    again = client.post("/auth/register", json={"name": NAME, "email": email, "password": PASSWORD})
    assert again.status_code == 200 and again.json()["user"]["email"] == email


def test_a_deleted_users_token_never_works_for_whoever_gets_their_id_next():
    """SQLite gives the highest deleted id to the next account. The old token names that id."""
    import time

    from app.utils.security import create_access_token

    _, headers, _ = _admin()
    uid, old_headers, old_email = _account()
    assert client.delete(f"/admin/users/{uid}", headers=headers).status_code == 200

    newcomer_id, newcomer_headers, newcomer_email = _account()
    assert client.get("/auth/me", headers=newcomer_headers).json()["email"] == newcomer_email
    stolen = client.get("/auth/me", headers=old_headers)
    assert stolen.status_code == 401, "a deleted user's token must not open someone else's account"

    # Same id AND same email (the person re-registered): a token from before the new account
    # existed is still refused.
    victim_id, _, email = _account()
    old_token = create_access_token(victim_id, email)
    assert client.delete(f"/admin/users/{victim_id}", headers=headers).status_code == 200
    time.sleep(6.5)
    again = client.post("/auth/register", json={"name": NAME, "email": email, "password": PASSWORD}).json()
    fresh = {"Authorization": f"Bearer {again['token']}"}
    assert client.get("/auth/me", headers=fresh).status_code == 200
    if again["user"]["id"] == victim_id:
        assert client.get("/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401


def _legacy_upload(user_id, content, status="processed"):
    """An upload from before stored_filename existed: a file on disk and only a content hash."""
    path = Path(UPLOAD_DIR) / f"{uuid.uuid4().hex}_legacy.pdf"
    path.write_bytes(content)
    db = SessionLocal()
    try:
        db.add(Submission(user_id=user_id, source_type="resume", status=status, original_filename="old.pdf",
                          content_hash=hashlib.sha256(content).hexdigest()))
        db.commit()
    finally:
        db.close()
    return path


def test_delete_finds_older_files_by_content_hash():
    _, headers, _ = _admin()
    uid, _, _ = _account()
    legacy = _legacy_upload(uid, b"%PDF-legacy " + uuid.uuid4().bytes)
    result = client.delete(f"/admin/users/{uid}", headers=headers).json()
    assert result["files_removed"] == 1 and result["older_files_not_located"] == 0
    assert not legacy.exists()


def test_delete_never_removes_a_file_someone_else_also_uploaded():
    _, headers, _ = _admin()
    uid, _, _ = _account()
    other, _, _ = _account()
    content = b"%PDF-shared " + uuid.uuid4().bytes
    first = _legacy_upload(uid, content)
    second = _legacy_upload(other, content)
    result = client.delete(f"/admin/users/{uid}", headers=headers).json()
    assert result["files_removed"] == 0 and result["older_files_not_located"] == 1
    assert first.exists() and second.exists(), "ambiguous files are reported, not guessed at"
    first.unlink()
    second.unlink()


def test_delete_reports_a_file_that_was_already_missing():
    _, headers, _ = _admin()
    uid, user_headers, _ = _account()
    submission_id, _ = _upload_resume(uid, user_headers)
    _stored_file(submission_id)[0].unlink()
    result = client.delete(f"/admin/users/{uid}", headers=headers).json()
    assert result["files_removed"] == 0 and result["files_already_missing"] == 1
    assert _get_user(uid) is None


# ====================== documents ======================

SUBMISSION_FIELDS = {"id", "user", "source_type", "original_filename", "size_bytes", "status", "error_message", "created_at"}


def test_submission_list_returns_metadata_only():
    _, headers, _ = _admin()
    uid, user_headers, email = _account()
    marker = "ZEBRAQUARTZ" + uuid.uuid4().hex
    submission_id, data = _upload_resume(uid, user_headers, extra=marker)
    client.post(f"/resume/upload/{uid}", headers=user_headers, files={"file": ("broken.pdf", b"%PDF-1.4 nope", "application/pdf")})

    listing = client.get("/admin/submissions", params={"user_id": uid}, headers=headers).json()
    assert listing["total"] == 2 and [i["status"] for i in listing["items"]] == ["failed", "processed"]
    for item in listing["items"]:
        assert set(item) == SUBMISSION_FIELDS
        assert item["user"] == {"id": uid, "name": NAME, "email": email}
        assert datetime.fromisoformat(item["created_at"].replace("Z", "+00:00")).utcoffset() == timedelta(0)
    processed = listing["items"][1]
    assert processed["id"] == submission_id and processed["size_bytes"] == len(data)
    assert processed["original_filename"] == "cv.pdf" and processed["error_message"] is None
    assert listing["items"][0]["error_message"] and listing["items"][0]["size_bytes"] is None
    assert marker not in json.dumps(listing)


def test_submission_filters_and_pagination():
    _, headers, _ = _admin()
    uid, user_headers, _ = _account()
    _upload_resume(uid, user_headers)
    for i in range(3):
        client.post(f"/ocr/certificate/{uid}", headers=user_headers,
                    files=[("files", (f"bad{i}.png", b"not an image", "image/png"))])

    def ask(**params):
        return client.get("/admin/submissions", params={"user_id": uid, **params}, headers=headers).json()

    assert ask()["total"] == 4
    assert ask(status="failed")["total"] == 3 and ask(status="processed")["total"] == 1
    assert ask(source="certificate")["total"] == 3 and ask(source="resume")["total"] == 1
    assert ask(source="certificate", status="processed")["total"] == 0
    assert ask(status="name_mismatch") == {"items": [], "total": 0, "page": 1, "page_size": 20, "pages": 1}
    page = ask(page_size=3, page=2)
    assert (page["total"], page["pages"], len(page["items"])) == (4, 2, 1)
    everything = client.get("/admin/submissions", headers=headers).json()
    assert everything["total"] >= 4 and len(everything["items"]) <= 20
    ids = [item["id"] for item in everything["items"]]
    assert ids == sorted(ids, reverse=True), "newest first"


def test_long_error_messages_are_cut_in_the_admin_list():
    _, headers, _ = _admin()
    uid, _, _ = _account()
    db = SessionLocal()
    try:
        db.add(Submission(user_id=uid, source_type="resume", status="failed", original_filename="x.pdf",
                          error_message="E" * 300 + "TAIL-THAT-MUST-NOT-APPEAR" + "x" * 5000,
                          raw_text="FULL DOCUMENT BODY " * 100))
        db.commit()
    finally:
        db.close()
    body = client.get("/admin/submissions", params={"user_id": uid}, headers=headers).text
    assert "TAIL-THAT-MUST-NOT-APPEAR" not in body and "FULL DOCUMENT BODY" not in body
    assert len(json.loads(body)["items"][0]["error_message"]) == 300


def test_no_document_text_or_secret_leaks_from_any_admin_endpoint():
    admin_id, headers, _ = _admin()
    uid, user_headers, email = _account()
    marker = "ZEBRAQUARTZ" + uuid.uuid4().hex
    _upload_resume(uid, user_headers, extra=marker)
    cert = _pdf(["Certificate awarded to", NAME, f"Private course {marker}"])
    client.post(f"/ocr/certificate/{uid}", headers=user_headers, files=[("files", ("cert.pdf", cert, "application/pdf"))])
    token = user_headers["Authorization"].split()[1]
    db = SessionLocal()
    try:
        raw = [r.raw_text for r in db.query(Submission).filter(Submission.user_id == uid)]
        hashed = db.query(User).filter(User.id == uid).one().hashed_password
    finally:
        db.close()
    assert any(marker in (text or "") for text in raw), "the marker really is stored as document text"

    responses = [
        client.get("/admin/stats", headers=headers),
        client.get("/admin/users", params={"search": email}, headers=headers),
        client.get("/admin/users", params={"page_size": 100}, headers=headers),
        client.get("/admin/submissions", params={"user_id": uid}, headers=headers),
        client.get("/admin/submissions", params={"page_size": 100}, headers=headers),
        client.get("/admin/activity", params={"user_id": uid}, headers=headers),
        client.get("/admin/activity", params={"page_size": 100}, headers=headers),
        client.patch(f"/admin/users/{uid}", json={"is_active": False}, headers=headers),
        client.delete(f"/admin/users/{uid}", headers=headers),
    ]
    for response in responses:
        assert response.status_code == 200, response.text
        text = response.text
        assert marker not in text
        assert "raw_text" not in text and "hashed_password" not in text and "evidence" not in text
        assert hashed not in text and token not in text and PASSWORD not in text


# ====================== activity ======================

def test_activity_list_filters_and_shows_who_did_what():
    admin_id, headers, admin_email = _admin()
    uid, user_headers, email = _account()
    _upload_resume(uid, user_headers)
    client.get(f"/report/{uid}", headers=user_headers)
    client.patch(f"/admin/users/{uid}", json={"is_active": False}, headers=headers)

    mine = client.get("/admin/activity", params={"user_id": uid}, headers=headers).json()
    assert [i["action"] for i in mine["items"]] == ["report_view", "upload", "register"], "newest first"
    for item in mine["items"]:
        assert set(item) == {"id", "user", "action", "details", "ip", "created_at"}
        assert item["user"] == {"id": uid, "name": NAME, "email": email} and item["ip"] == "testclient"
    uploads = client.get("/admin/activity", params={"user_id": uid, "action": "upload"}, headers=headers).json()
    assert uploads["total"] == 1 and uploads["items"][0]["details"]["status"] == "processed"

    admin_writes = client.get("/admin/activity", params={"user_id": admin_id, "action": "admin_user_update"}, headers=headers).json()
    assert admin_writes["total"] == 1
    assert admin_writes["items"][0]["user"]["email"] == admin_email
    assert admin_writes["items"][0]["details"]["target_user_id"] == uid

    paged = client.get("/admin/activity", params={"user_id": uid, "page_size": 2, "page": 2}, headers=headers).json()
    assert (paged["total"], paged["pages"], [i["action"] for i in paged["items"]]) == (3, 2, ["register"])
    assert client.get("/admin/activity", params={"action": "no_such_action"}, headers=headers).json()["total"] == 0


def test_activity_rows_without_a_user_are_listed_as_anonymous():
    _, headers, _ = _admin()
    client.post("/auth/login", json={"email": f"ghost{uuid.uuid4().hex[:10]}@gmail.com", "password": "Wrong-Guess-123!"})
    failures = client.get("/admin/activity", params={"action": "login_failure", "page_size": 100}, headers=headers).json()
    assert any(item["user"] is None for item in failures["items"])


def test_reading_admin_pages_is_not_itself_logged_as_a_write():
    admin_id, headers, _ = _admin()
    for path in ADMIN_GETS:
        client.get(path, headers=headers)
    assert _activity(admin_id, activity.ADMIN_USER_UPDATE) == [] and _activity(admin_id, activity.DELETE) == []


# ====================== ADMIN_EMAILS bootstrap ======================

def test_admin_emails_setting_is_parsed():
    settings = load_settings({"SECRET_KEY": "k" * 48, "ADMIN_EMAILS": " Boss.Person@Gmail.com , second@gmail.com,, "})
    assert settings.admin_emails == ("boss.person@gmail.com", "second@gmail.com")
    assert load_settings({"SECRET_KEY": "k" * 48}).admin_emails == ()


def test_a_listed_email_becomes_admin_at_registration(monkeypatch):
    local = f"boss{uuid.uuid4().hex[:10]}"
    monkeypatch.setattr(admin_service, "ADMIN_EMAILS", frozenset({f"{local}@gmail.com"}))
    # registered with dots and capitals: the same mailbox by the canonical-email rules
    dotted = f"{local[:4]}.{local[4:]}@Gmail.com".upper()
    r = client.post("/auth/register", json={"name": "Boss Person", "email": dotted, "password": PASSWORD})
    assert r.status_code == 200 and r.json()["user"]["role"] == "admin"
    uid = r.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {r.json()['token']}"}
    assert client.get("/admin/stats", headers=headers).status_code == 200
    assert _activity(uid, activity.ROLE_CHANGE) == [
        {"details": {"role": "admin", "source": "ADMIN_EMAILS"}, "ip": "testclient"}]


def test_a_listed_email_becomes_admin_at_next_login_and_is_never_demoted_by_the_list(monkeypatch):
    uid, headers, email = _account()
    assert client.get("/admin/stats", headers=headers).status_code == 403

    monkeypatch.setattr(admin_service, "ADMIN_EMAILS", frozenset({admin_service.canonical_email(email)}))
    assert client.get("/admin/stats", headers=headers).status_code == 403, "not until they sign in again"
    login = client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert login.json()["user"]["role"] == "admin"
    assert client.get("/admin/stats", headers=headers).status_code == 200
    client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert len(_activity(uid, activity.ROLE_CHANGE)) == 1, "promoted once, logged once"

    monkeypatch.setattr(admin_service, "ADMIN_EMAILS", frozenset())
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).json()["user"]["role"] == "admin"


def test_unlisted_and_disabled_accounts_are_not_promoted(monkeypatch):
    uid, _, email = _account()
    monkeypatch.setattr(admin_service, "ADMIN_EMAILS", frozenset({"someone.else@gmail.com"}))
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).json()["user"]["role"] == "user"

    monkeypatch.setattr(admin_service, "ADMIN_EMAILS", frozenset({admin_service.canonical_email(email)}))
    _set(uid, is_active=False)
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 403
    assert client.post("/auth/login", json={"email": email, "password": "Wrong-Guess-123!"}).status_code == 401
    assert _get_user(uid) == {"role": "user", "is_active": False}
