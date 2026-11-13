"""Activity log: redaction, never raising, and one row at each call site."""
import io
import json
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal
from app.logging_config import REDACTED
from app.main import app
from app.models.db_models import ActivityLog, SkillScore, User
from app.services import activity
from app.services.activity import clean_details, current_ip, log_activity
from app.services.rate_limit import login_guard

client = TestClient(app)
NAME = "Tarun Example"
PASSWORD = "Sup3r$ecretPassw0rd!"
JWT_LIKE = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"


def _account(name=NAME):
    email = f"act{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}, email, body["token"]


def _rows(user_id=None, action=None):
    db = SessionLocal()
    try:
        query = db.query(ActivityLog)
        if user_id is not None:
            query = query.filter(ActivityLog.user_id == user_id)
        if action is not None:
            query = query.filter(ActivityLog.action == action)
        return [{"id": r.id, "user_id": r.user_id, "action": r.action, "details": r.details,
                 "ip": r.ip, "created_at": r.created_at} for r in query.order_by(ActivityLog.id)]
    finally:
        db.close()


def _actions(user_id):
    return [r["action"] for r in _rows(user_id)]


def _pdf(lines):
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for i, line in enumerate(lines):
        c.drawString(50, 800 - 22 * i, line)
    c.save()
    return buf.getvalue()


# ---------- redaction ----------

@pytest.mark.parametrize("key", [
    "password", "Password", "new_password", "hashed_password", "user_password_hash", "passwd",
    "token", "access_token", "refresh_token", "jwt", "Authorization", "api_key", "apiKey", "X-Api-Key",
    "secret", "secret_key", "client_secret", "cookie",
    "raw_text", "cv_text", "resume_text", "document_text", "file_content",
])
def test_sensitive_keys_are_never_stored(key):
    cleaned = clean_details({key: "hunter2-very-secret", "ok": "kept"})
    assert cleaned == {key: REDACTED, "ok": "kept"}


def test_sensitive_keys_are_redacted_at_any_depth_and_in_lists():
    cleaned = clean_details({
        "outer": {"password": "hunter2", "inner": {"token": "abc", "fine": 1}},
        "items": [{"raw_text": "the whole cv"}, {"name": "x"}],
        "count": 3, "flag": True, "nothing": None, "ratio": 0.5,
    })
    assert cleaned == {
        "outer": {"password": REDACTED, "inner": {"token": REDACTED, "fine": 1}},
        "items": [{"raw_text": REDACTED}, {"name": "x"}],
        "count": 3, "flag": True, "nothing": None, "ratio": 0.5,
    }
    assert "hunter2" not in json.dumps(cleaned) and "the whole cv" not in json.dumps(cleaned)


def test_secrets_hidden_inside_ordinary_values_are_redacted():
    cleaned = clean_details({
        "note": f"header was Bearer {JWT_LIKE}",
        "url": f"https://x.example.com/cb?next=1 {JWT_LIKE}",
        "line": "login with password=hunter2 failed",
    })
    dumped = json.dumps(cleaned)
    assert JWT_LIKE not in dumped and "hunter2" not in dumped
    assert REDACTED in cleaned["note"] and REDACTED in cleaned["line"]


def test_long_values_are_cut_so_a_document_cannot_be_stored():
    document = "Experienced engineer with ten years of Python. " * 200
    cleaned = clean_details({"summary": document, "blob": document.encode()})
    assert len(cleaned["summary"]) <= activity.MAX_STRING + 3
    assert cleaned["blob"] == f"[{len(document.encode())} bytes]"
    assert len(json.dumps(cleaned)) < 500


def test_details_are_bounded_in_size_and_depth_and_always_json():
    huge = {f"k{i}": i for i in range(500)}
    deep = current = {}
    for _ in range(20):
        current["next"] = {}
        current = current["next"]

    class Odd:
        def __str__(self):
            return "odd-object"

    cleaned = clean_details({"huge": huge, "deep": deep, "list": list(range(500)), "odd": Odd(), "set": {1}})
    assert len(cleaned["huge"]) == activity.MAX_ITEMS + 1
    assert len(cleaned["list"]) == activity.MAX_ITEMS + 1
    assert "[nested too deep]" in json.dumps(cleaned["deep"])
    assert cleaned["odd"] == "odd-object" and cleaned["set"] == [1]
    assert len(json.dumps(cleaned)) < 5000


def test_none_and_non_dict_details_are_handled():
    assert clean_details(None) is None
    assert clean_details({}) == {}
    assert clean_details("just text") == {"value": "just text"}
    assert clean_details(["a", {"password": "x"}]) == {"value": ["a", {"password": REDACTED}]}


def test_log_activity_stores_the_cleaned_details():
    uid, _, _, _ = _account()
    db = SessionLocal()
    try:
        log_activity(db, uid, "custom_action", {"password": "hunter2", "token": JWT_LIKE, "raw_text": "cv body",
                                                "source": "resume", "nested": {"api_key": "k-123"}}, ip="10.1.2.3")
    finally:
        db.close()
    row = _rows(uid, "custom_action")[0]
    assert row["details"] == {"password": REDACTED, "token": REDACTED, "raw_text": REDACTED,
                              "source": "resume", "nested": {"api_key": REDACTED}}
    assert row["ip"] == "10.1.2.3"
    assert row["created_at"].tzinfo is not None and row["created_at"].utcoffset().total_seconds() == 0


# ---------- never raises ----------

def test_log_activity_accepts_a_user_object_an_id_or_nobody():
    uid, _, _, _ = _account()
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == uid).one()
        log_activity(db, user, "by_object")
        log_activity(db, uid, "by_id")
        marker = uuid.uuid4().hex
        log_activity(db, None, "by_nobody", {"marker": marker})
    finally:
        db.close()
    assert {"by_object", "by_id"} <= set(_actions(uid))
    anonymous = [r for r in _rows(action="by_nobody") if r["details"] == {"marker": marker}]
    assert len(anonymous) == 1 and anonymous[0]["user_id"] is None


def test_log_activity_never_raises_whatever_it_is_given():
    class Broken:
        def __getattr__(self, name):
            raise RuntimeError("database is on fire")

    log_activity(Broken(), None, "anything", {"a": 1})
    log_activity(None, None, "anything")
    db = SessionLocal()
    try:
        log_activity(db, object(), "odd_user")                      # not a user, no id
        log_activity(db, None, "x" * 500, {"a": 1})                 # action far too long
        log_activity(db, None, None)                                # no action at all
        log_activity(db, None, "weird_details", {1: {2: object()}})
        log_activity(db, None, "weird_ip", ip="y" * 500)
        assert db.query(ActivityLog).filter(ActivityLog.action == "x" * 64).count() >= 1
        assert db.query(ActivityLog).filter(ActivityLog.action == "weird_ip").first().ip == "y" * 64
    finally:
        db.close()


def test_a_failed_log_write_does_not_raise_or_undo_the_callers_work(tmp_path):
    """No activity_logs table at all: the insert fails inside its savepoint and nothing else is lost."""
    engine = create_engine(f"sqlite:///{(tmp_path / 'partial.db').as_posix()}")
    Base.metadata.tables["users"].create(engine)
    try:
        with Session(engine) as db:
            db.add(User(name="Pending Person", email="pending@gmail.com", email_canonical="pending@gmail.com"))
            log_activity(db, None, "will_fail", {"a": 1})     # must not raise
            db.commit()                                        # the caller's own commit still works
        with Session(engine) as db:
            assert db.query(User).filter(User.email == "pending@gmail.com").count() == 1
    finally:
        engine.dispose()


def test_ip_comes_from_the_request_and_is_empty_outside_one():
    assert current_ip.get() is None
    uid, _, _, _ = _account()
    assert _rows(uid, activity.REGISTER)[0]["ip"] == "testclient"
    db = SessionLocal()
    try:
        log_activity(db, uid, "outside_request")
    finally:
        db.close()
    assert _rows(uid, "outside_request")[0]["ip"] is None


# ---------- call sites ----------

def test_register_and_login_are_logged():
    uid, _, email, _ = _account()
    assert _actions(uid) == [activity.REGISTER]

    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    assert client.post("/auth/login", json={"email": email, "password": "Wrong-Guess-123!"}).status_code == 401
    assert _actions(uid) == [activity.REGISTER, activity.LOGIN_SUCCESS, activity.LOGIN_FAILURE]
    failure = _rows(uid, activity.LOGIN_FAILURE)[0]
    assert failure["details"]["reason"] == "bad_credentials" and failure["ip"] == "testclient"


def test_failed_login_for_an_unknown_email_is_logged_without_a_user_or_the_email():
    before = len(_rows(action=activity.LOGIN_FAILURE))
    unknown = f"nobody{uuid.uuid4().hex[:10]}@gmail.com"
    assert client.post("/auth/login", json={"email": unknown, "password": "Wrong-Guess-123!"}).status_code == 401
    rows = _rows(action=activity.LOGIN_FAILURE)
    assert len(rows) == before + 1
    assert rows[-1]["user_id"] is None and rows[-1]["details"]["reason"] == "bad_credentials"
    assert unknown not in json.dumps(rows[-1]["details"])


def test_locked_out_attempts_are_logged_with_their_reason():
    uid, _, email, _ = _account()
    for _ in range(login_guard.max_failures):
        client.post("/auth/login", json={"email": email, "password": "Wrong-Guess-123!"})
    before = len(_rows(action=activity.LOGIN_FAILURE))
    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 429
    rows = _rows(action=activity.LOGIN_FAILURE)
    assert len(rows) == before + 1 and rows[-1]["details"] == {"reason": "locked_out"}
    assert _rows(uid, activity.LOGIN_FAILURE)[-1]["details"]["locked_for_seconds"] == login_guard.base_seconds


def test_every_upload_is_logged_with_its_outcome_and_no_content():
    uid, h, _, _ = _account()
    marker = "ZEBRAQUARTZ" + uuid.uuid4().hex
    resume = _pdf([NAME, "Skills", "Python, Docker", f"Private note {marker}"])
    assert client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", resume, "application/pdf")}).json()["status"] == "processed"
    client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", resume, "application/pdf")})          # duplicate
    client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("bad.pdf", b"%PDF-1.4 broken", "application/pdf")})  # failed
    client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("x.pdf", b"not a pdf", "application/pdf")})    # 400: nothing recorded

    uploads = _rows(uid, activity.UPLOAD)
    assert [(u["details"]["source"], u["details"]["status"], u["details"]["filename"]) for u in uploads] == [
        ("resume", "processed", "cv.pdf"), ("resume", "duplicate", "cv.pdf"), ("resume", "failed", "bad.pdf")]
    assert all(isinstance(u["details"]["submission_id"], int) and u["ip"] == "testclient" for u in uploads)
    assert set(uploads[0]["details"]) == {"source", "submission_id", "status", "filename"}
    assert marker not in json.dumps([u["details"] for u in uploads])


def test_each_file_in_a_certificate_batch_and_linkedin_uploads_are_logged():
    uid, h, _, _ = _account()
    files = [("files", ("one.pdf", _pdf(["Certificate awarded to", NAME, "Docker"]), "application/pdf")),
             ("files", ("notes.txt", b"not a certificate", "text/plain")),
             ("files", ("two.pdf", _pdf(["Certificate awarded to", NAME, "Kubernetes"]), "application/pdf"))]
    assert len(client.post(f"/ocr/certificate/{uid}", headers=h, files=files).json()) == 3
    client.post(f"/ocr/linkedin/{uid}", headers=h, files={"file": ("li.pdf", b"nope", "application/pdf")})

    uploads = _rows(uid, activity.UPLOAD)
    assert [(u["details"]["source"], u["details"]["filename"]) for u in uploads] == [
        ("certificate", "one.pdf"), ("certificate", "notes.txt"), ("certificate", "two.pdf"), ("linkedin", "li.pdf")]
    assert uploads[1]["details"]["status"] == "failed" and uploads[3]["details"]["status"] == "failed"


def test_github_analysis_is_logged_as_an_upload(monkeypatch):
    from app.routers import github as github_router

    def not_found(username):
        raise ValueError("GitHub user not found")

    monkeypatch.setattr(github_router, "fetch_github_profile", not_found)
    uid, h, _, _ = _account()
    r = client.post(f"/github/analyze/{uid}", headers=h, params={"username": "octocat"})
    assert r.status_code == 200 and r.json()["status"] == "failed"
    upload = _rows(uid, activity.UPLOAD)[0]
    assert upload["details"]["source"] == "github" and upload["details"]["status"] == "failed"


def test_report_view_is_logged_and_writes_nothing_else():
    uid, h, _, _ = _account()
    client.post(f"/resume/upload/{uid}", headers=h,
                files={"file": ("cv.pdf", _pdf([NAME, "Skills", "Python, Docker, React"]), "application/pdf")})
    db = SessionLocal()
    try:
        scores_before = db.query(SkillScore).count()
    finally:
        db.close()

    for _ in range(3):
        report = client.get(f"/report/{uid}", headers=h)
        assert report.status_code == 200 and report.json()["all_scores"], "the report still has its scores"

    assert len(_rows(uid, activity.REPORT_VIEW)) == 3
    db = SessionLocal()
    try:
        assert db.query(SkillScore).count() == scores_before, "viewing a report must not save score rows"
    finally:
        db.close()


def test_someone_elses_report_is_refused_and_not_logged_as_a_view():
    alice, _, _, _ = _account()
    _, bob_headers, _, _ = _account()
    assert client.get(f"/report/{alice}", headers=bob_headers).status_code == 403
    assert _rows(alice, activity.REPORT_VIEW) == []


def test_mock_test_start_and_finish_are_logged():
    uid, h, _, _ = _account()
    session = client.post("/mock/sessions", json={"kind": "test", "role": "Backend Engineer"}, headers=h).json()
    assert client.post(f"/mock/sessions/{session['id']}/submit", headers=h).json()["status"] == "submitted"
    client.post(f"/mock/sessions/{session['id']}/submit", headers=h)  # already finished: not logged again

    start = _rows(uid, activity.MOCK_START)
    finish = _rows(uid, activity.MOCK_FINISH)
    assert len(start) == 1 and len(finish) == 1
    assert start[0]["details"] == {"session_id": session["id"], "kind": "test", "role": "Backend Engineer"}
    assert finish[0]["details"] == {"session_id": session["id"], "kind": "test", "role": "Backend Engineer",
                                    "status": "submitted", "reason": "submitted"}


def test_mock_test_ended_by_violations_is_logged_with_the_reason():
    from app.services import mock_engine as eng

    uid, h, _, _ = _account()
    session = client.post("/mock/sessions", json={"kind": "test", "role": "Backend Engineer"}, headers=h).json()
    violation = sorted(eng.VIOLATION_TYPES)[0]
    state = session
    for _ in range(20):
        state = client.post(f"/mock/sessions/{session['id']}/events", json={"type": violation}, headers=h).json()
        if state["status"] != "active":
            break
    assert state["status"] == "terminated"
    finish = _rows(uid, activity.MOCK_FINISH)
    assert len(finish) == 1 and finish[0]["details"]["status"] == "terminated"
    assert finish[0]["details"]["reason"] in {"integrity", "violations"}


def test_interview_start_and_finish_are_logged_without_answers():
    from app.routers.interview import BROWSER_SIGNALS

    uid, h, _, _ = _account()
    started = client.post("/interview/sessions", json={"role": "Backend Engineer"}, headers=h).json()
    answer_text = "My private answer " + uuid.uuid4().hex
    client.post(f"/interview/sessions/{started['id']}/answer", json={"answer": answer_text + " with detail " * 5}, headers=h)
    assert _rows(uid, activity.INTERVIEW_FINISH) == [], "an interview in progress is not finished"

    signal = sorted(BROWSER_SIGNALS)[0]
    body = {}
    for _ in range(30):
        body = client.post(f"/interview/sessions/{started['id']}/event", json={"type": signal}, headers=h).json()
        if body.get("auto_submitted") or body.get("status") == "finished":
            break
    assert body["status"] == "finished"
    client.post(f"/interview/sessions/{started['id']}/event", json={"type": signal}, headers=h)  # already finished

    assert _rows(uid, activity.INTERVIEW_START)[0]["details"] == {"session_id": started["id"], "role": "Backend Engineer"}
    finish = _rows(uid, activity.INTERVIEW_FINISH)
    assert len(finish) == 1
    assert finish[0]["details"]["session_id"] == started["id"] and finish[0]["details"]["reason"] == "integrity"
    assert answer_text not in json.dumps([r["details"] for r in _rows(uid)])


def test_nothing_sensitive_reaches_the_activity_log_in_a_full_session():
    uid, h, email, token = _account()
    wrong = "Wr0ng-Guess-" + uuid.uuid4().hex
    marker = "ZEBRAQUARTZ" + uuid.uuid4().hex
    client.post("/auth/login", json={"email": email, "password": wrong})
    client.post("/auth/login", json={"email": email, "password": PASSWORD})
    client.post(f"/resume/upload/{uid}", headers=h,
                files={"file": ("cv.pdf", _pdf([NAME, "Skills", "Python", f"Note {marker}"]), "application/pdf")})
    client.get(f"/report/{uid}", headers=h)
    session = client.post("/mock/sessions", json={"kind": "test", "role": "Backend Engineer"}, headers=h).json()
    client.post(f"/mock/sessions/{session['id']}/submit", headers=h)

    rows = _rows(uid)
    assert [r["action"] for r in rows] == [
        activity.REGISTER, activity.LOGIN_FAILURE, activity.LOGIN_SUCCESS, activity.UPLOAD,
        activity.REPORT_VIEW, activity.MOCK_START, activity.MOCK_FINISH]
    everything = json.dumps([{**r, "created_at": r["created_at"].isoformat()} for r in rows])
    for secret in (PASSWORD, wrong, token, token.split(".")[2], marker, email):
        assert secret not in everything
    assert all(r["ip"] == "testclient" and r["user_id"] == uid for r in rows)
    stamps = [r["created_at"] for r in rows]
    assert stamps == sorted(stamps) and all(s.tzinfo is not None for s in stamps)


def test_every_delete_route_is_known_and_the_user_delete_is_logged():
    """Was a reminder that failed as soon as any DELETE route appeared. Now there is one, so
    this pins the list (a new DELETE route must be added here and must log) and proves the
    existing one writes a `delete` row naming the admin who did it."""
    assert activity.DELETE == "delete"
    delete_routes = sorted(r.path for r in app.routes if "DELETE" in getattr(r, "methods", set()))
    assert delete_routes == ["/admin/users/{user_id}"], \
        "a new DELETE route exists: make it call log_activity(db, user, activity.DELETE, ...) and list it here"

    admin_id, admin_headers, _, _ = _account()
    db = SessionLocal()
    try:
        db.query(User).filter(User.id == admin_id).one().role = "admin"
        db.commit()
    finally:
        db.close()
    victim_id, _, _, _ = _account()
    before = len(_rows(admin_id, activity.DELETE))

    assert client.delete(f"/admin/users/{victim_id}", headers=admin_headers).status_code == 200

    logged = _rows(admin_id, activity.DELETE)
    assert len(logged) == before + 1
    assert logged[-1]["details"]["target_user_id"] == victim_id and logged[-1]["ip"] == "testclient"
