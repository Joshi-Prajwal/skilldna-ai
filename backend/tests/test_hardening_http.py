"""Security headers, CORS, health, version, and logging that cannot leak secrets."""
import io
import json
import logging
import uuid

import pytest
from fastapi.testclient import TestClient

import app as app_package
import app.main as main_module
from app import database
from app.config import settings
from app.logging_config import JsonFormatter, REDACTED, RedactingFilter, log, redact
from app.main import app

client = TestClient(app)
ALLOWED_ORIGIN = "http://localhost:5173"
PASSWORD = "Sup3r$ecretPassw0rd!"


def _account(name="Tarun Example"):
    email = f"http{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], body["token"], email


# ---------- security headers ----------

@pytest.mark.parametrize("method,path", [
    ("GET", "/"), ("GET", "/health"), ("GET", "/profile"),          # 200, 200, 401
    ("GET", "/no-such-route"), ("POST", "/auth/login"),             # 404, 422
])
def test_every_response_carries_the_security_headers(method, path):
    r = client.request(method, path)
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert r.headers["Referrer-Policy"] == "no-referrer"
    csp = r.headers["Content-Security-Policy"]
    assert "default-src 'none'" in csp and "frame-ancestors 'none'" in csp
    assert "unsafe-inline" not in csp and "*" not in csp
    assert len(r.headers["X-Request-ID"]) == 16


def test_hsts_is_only_sent_in_production():
    assert not settings.is_production
    assert "Strict-Transport-Security" not in client.get("/").headers


def test_docs_page_gets_a_csp_it_can_run_under_and_is_still_not_frameable():
    r = client.get("/docs")
    assert r.status_code == 200
    csp = r.headers["Content-Security-Policy"]
    assert "cdn.jsdelivr.net" in csp and "frame-ancestors 'none'" in csp
    assert r.headers["X-Frame-Options"] == "DENY"


# ---------- CORS ----------

def _preflight(origin, method="POST", headers="authorization,content-type"):
    return client.options("/auth/login", headers={
        "Origin": origin, "Access-Control-Request-Method": method, "Access-Control-Request-Headers": headers})


def test_cors_is_never_a_wildcard():
    assert "*" not in settings.cors_origins
    r = _preflight(ALLOWED_ORIGIN)
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == ALLOWED_ORIGIN
    assert "access-control-allow-credentials" not in r.headers, "bearer tokens only, no cookies"


def test_cors_allows_only_the_methods_and_headers_the_frontend_uses():
    r = _preflight(ALLOWED_ORIGIN)
    methods = {m.strip() for m in r.headers["access-control-allow-methods"].split(",")}
    assert methods == {"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
    allowed = {h.strip().lower() for h in r.headers["access-control-allow-headers"].split(",")}
    assert {"authorization", "content-type"} <= allowed
    assert "x-evil" not in allowed

    for method in ("TRACE", "CONNECT", "PROPFIND"):
        assert _preflight(ALLOWED_ORIGIN, method=method).status_code == 400
    assert _preflight(ALLOWED_ORIGIN, headers="x-evil").status_code == 400


@pytest.mark.parametrize("origin", ["https://evil.example.com", "http://localhost:9999", "null"])
def test_unknown_origins_are_not_allowed(origin):
    r = _preflight(origin)
    assert r.status_code == 400
    assert "access-control-allow-origin" not in r.headers
    simple = client.get("/health", headers={"Origin": origin})
    assert "access-control-allow-origin" not in simple.headers


def test_error_and_429_responses_are_readable_by_the_frontend(rate_limits):
    rate_limits.limits["auth"] = 1
    body = {"email": f"x{uuid.uuid4().hex[:8]}@gmail.com", "password": PASSWORD}
    client.post("/auth/login", json=body, headers={"Origin": ALLOWED_ORIGIN})
    r = client.post("/auth/login", json=body, headers={"Origin": ALLOWED_ORIGIN})
    assert r.status_code == 429
    assert r.headers["access-control-allow-origin"] == ALLOWED_ORIGIN
    exposed = {h.strip().lower() for h in r.headers["access-control-expose-headers"].split(",")}
    assert "retry-after" in exposed


# ---------- health and version ----------

def test_health_checks_the_database_and_keeps_its_response_shape():
    r = client.get("/health")
    assert r.status_code == 200 and r.json() == {"status": "healthy"}
    assert database.check_connection() is True


def test_health_is_503_when_the_database_does_not_answer(monkeypatch):
    monkeypatch.setattr(main_module, "check_connection", lambda: False)
    r = client.get("/health")
    assert r.status_code == 503 and r.json() == {"status": "unhealthy"}


def test_check_connection_reports_a_broken_database(monkeypatch, tmp_path):
    from sqlalchemy import create_engine
    broken = create_engine(f"sqlite:///{(tmp_path / 'missing-dir' / 'x.db').as_posix()}")
    monkeypatch.setattr(database, "engine", broken)
    assert database.check_connection() is False
    assert client.get("/health").status_code == 503


def test_version_is_2_0_0_and_comes_from_one_place():
    assert app_package.__version__ == "2.0.0"
    assert app.version == app_package.__version__
    assert client.get("/").json() == {"status": "ok", "service": "SkillDNA AI backend", "version": "2.0.0"}
    assert client.get("/openapi.json").json()["info"]["version"] == "2.0.0"


# ---------- logging ----------

JWT_LIKE = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"


def test_redact_removes_tokens_and_credentials_from_text():
    assert JWT_LIKE not in redact(f"token was {JWT_LIKE} ok")
    assert "abc.def-123" not in redact("Authorization: Bearer abc.def-123")
    for leaky in ("password=hunter2", 'password: "hunter2"', '{"password": "hunter2"}', "secret_key=hunter2",
                  "api_key=hunter2", "token=hunter2"):
        cleaned = redact(leaky)
        assert "hunter2" not in cleaned and REDACTED in cleaned, leaky
    assert redact("user 42 uploaded a resume") == "user 42 uploaded a resume"


def test_redact_truncates_long_text_so_a_whole_document_cannot_be_logged():
    cv = "Experienced engineer. " * 400
    cleaned = redact(cv)
    assert len(cleaned) < 600 and "truncated" in cleaned


def _records(caplog):
    """Everything a handler could emit for each record: the JSON line with all extra fields."""
    return [JsonFormatter().format(r) for r in caplog.records if r.name == "skilldna"]


def test_sensitive_extra_fields_and_messages_are_redacted(caplog):
    caplog.set_level(logging.DEBUG, logger="skilldna")
    log.info("user signed in with password=%s", "hunter2", extra={
        "password": "hunter2", "token": JWT_LIKE, "authorization": f"Bearer {JWT_LIKE}",
        "raw_text": "full cv text here", "user_id": 42, "nested": {"password": "hunter2", "ok": "fine"},
        "note": f"header was Bearer {JWT_LIKE}"})
    line = _records(caplog)[-1]
    entry = json.loads(line)
    assert "hunter2" not in line and JWT_LIKE not in line and "full cv text here" not in line
    assert entry["password"] == entry["token"] == entry["authorization"] == entry["raw_text"] == REDACTED
    assert entry["nested"] == {"password": REDACTED, "ok": "fine"}
    assert entry["user_id"] == 42 and entry["level"] == "INFO" and entry["logger"] == "skilldna"


def test_exceptions_are_logged_by_type_only(caplog):
    caplog.set_level(logging.DEBUG, logger="skilldna")
    try:
        raise ValueError("could not parse: password=hunter2 and the CV said CONFIDENTIAL-CV-LINE")
    except ValueError:
        log.exception("parse_failed")
    line = _records(caplog)[-1]
    assert "hunter2" not in line and "CONFIDENTIAL-CV-LINE" not in line and "Traceback" not in line
    assert json.loads(line)["error_type"] == "ValueError"


def test_filter_is_installed_on_the_application_logger():
    assert any(isinstance(f, RedactingFilter) for f in log.filters)
    assert any(isinstance(h.formatter, JsonFormatter) for h in log.handlers)


def test_real_requests_never_log_passwords_tokens_or_cv_text(caplog):
    from reportlab.pdfgen import canvas

    caplog.set_level(logging.DEBUG, logger="skilldna")
    uid, token, email = _account()
    headers = {"Authorization": f"Bearer {token}"}

    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    wrong = "Wr0ng-Guess-" + uuid.uuid4().hex
    assert client.post("/auth/login", json={"email": email, "password": wrong}).status_code == 401

    cv_marker = "ZEBRAQUARTZ" + uuid.uuid4().hex
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for i, text in enumerate(["Tarun Example", "Skills", "Python, Docker", f"Private note {cv_marker}"]):
        c.drawString(50, 800 - 22 * i, text)
    c.save()
    upload = client.post(f"/resume/upload/{uid}", headers=headers,
                         files={"file": ("cv.pdf", buf.getvalue(), "application/pdf")})
    assert upload.status_code == 200 and upload.json()["status"] == "processed", "the CV really was parsed"
    client.post(f"/resume/upload/{uid}", headers=headers, files={"file": ("cv.pdf", b"nope", "application/pdf")})
    client.get(f"/report/{uid}?probe={cv_marker}", headers=headers)
    client.post("/assistant/chat", json={"message": f"my password is {PASSWORD}"}, headers=headers)

    lines = _records(caplog)
    events = {json.loads(line)["event"] for line in lines}
    assert {"request", "login_failed", "login_succeeded", "upload_rejected"} <= events
    everything = "\n".join(lines)
    for secret in (PASSWORD, wrong, token, token.split(".")[2], cv_marker, settings.secret_key):
        assert secret not in everything
    for line in lines:
        json.loads(line)  # every line is valid JSON
