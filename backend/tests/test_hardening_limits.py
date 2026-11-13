"""Rate limiting (429 + Retry-After), login parity and lockout, and JWT changes."""
import time
import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.routers import auth as auth_router
from app.services.rate_limit import LoginGuard, RateLimiter, limiter, login_guard
from app.utils import security
from app.utils.security import SECRET_KEY, create_access_token, decode_access_token

client = TestClient(app)
PASSWORD = "TestPass123!"


def _email():
    return f"lim{uuid.uuid4().hex[:12]}@gmail.com"


def _account():
    email = _email()
    r = client.post("/auth/register", json={"name": "Limit Tester", "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}, email


def _login(email, password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def _assert_429(response):
    assert response.status_code == 429, response.text
    retry_after = response.headers.get("Retry-After")
    assert retry_after is not None and retry_after.isdigit(), "429 must carry Retry-After in whole seconds"
    assert int(retry_after) >= 1
    assert response.json()["detail"]
    return int(retry_after)


# ---------- rate limiting ----------

def test_limiter_is_off_by_default_under_pytest_and_easy_to_reset():
    assert limiter.enabled is False, "conftest sets RATE_LIMIT_ENABLED=0 so other suites are unaffected"
    for _ in range(settings.rate_limit_auth_per_minute + 5):
        assert _login(_email()).status_code == 401


def test_login_is_limited_to_ten_per_minute_per_ip(rate_limits):
    assert rate_limits.limits["auth"] == 10
    for _ in range(10):
        assert _login(_email()).status_code == 401
    retry_after = _assert_429(_login(_email()))
    assert retry_after <= 60


def test_register_is_limited_and_shares_the_sign_in_budget(rate_limits):
    for _ in range(10):
        r = client.post("/auth/register", json={"name": "X Y", "email": "not-gmail@example.com", "password": PASSWORD})
        assert r.status_code == 400
    _assert_429(client.post("/auth/register", json={"name": "A B", "email": _email(), "password": PASSWORD}))
    _assert_429(_login(_email()))


def test_reset_clears_the_counters(rate_limits):
    for _ in range(10):
        _login(_email())
    _assert_429(_login(_email()))
    rate_limits.reset()
    assert _login(_email()).status_code == 401


def test_disabling_the_limiter_stops_all_429s(rate_limits):
    rate_limits.enabled = False
    for _ in range(15):
        assert _login(_email()).status_code == 401


def test_upload_endpoints_are_limited_per_user(rate_limits):
    uid, h, _ = _account()
    other_uid, other_h, _ = _account()
    rate_limits.limits["upload"] = 3
    bad = {"file": ("cv.pdf", b"not a pdf", "application/pdf")}
    for _ in range(3):
        assert client.post(f"/resume/upload/{uid}", headers=h, files=bad).status_code == 400
    _assert_429(client.post(f"/resume/upload/{uid}", headers=h, files=bad))
    # one shared upload budget across the upload routes
    _assert_429(client.post(f"/ocr/linkedin/{uid}", headers=h, files=bad))
    _assert_429(client.post(f"/ocr/certificate/{uid}", headers=h, files=[("files", ("c.png", b"x", "image/png"))]))
    _assert_429(client.post(f"/github/analyze/{uid}", headers=h, params={"username": "octocat"}))
    # a different user is not affected
    assert client.post(f"/resume/upload/{other_uid}", headers=other_h, files=bad).status_code == 400


def test_default_upload_limit_is_twenty_per_minute(rate_limits):
    assert rate_limits.limits["upload"] == 20
    uid, h, _ = _account()
    bad = {"file": ("cv.pdf", b"not a pdf", "application/pdf")}
    codes = [client.post(f"/resume/upload/{uid}", headers=h, files=bad).status_code for _ in range(21)]
    assert codes[:20] == [400] * 20 and codes[20] == 429


def test_assistant_and_interview_endpoints_are_limited(rate_limits):
    _, h, _ = _account()
    rate_limits.limits["llm"] = 3
    for _ in range(3):
        assert client.post("/assistant/chat", json={"message": "What is SkillDNA?"}, headers=h).status_code == 200
    _assert_429(client.post("/assistant/chat", json={"message": "again"}, headers=h))
    _assert_429(client.post("/assistant/action", json={"action": "next"}, headers=h))
    _assert_429(client.post("/interview/sessions", json={"role": "Backend Engineer"}, headers=h))
    _assert_429(client.post("/interview/sessions/1/answer", json={"answer": "hello"}, headers=h))


def test_anonymous_assistant_use_is_limited_by_ip(rate_limits):
    rate_limits.limits["llm"] = 2
    for _ in range(2):
        assert client.post("/assistant/chat", json={"message": "hi"}).status_code == 200
    _assert_429(client.post("/assistant/chat", json={"message": "hi"}))


def test_unlimited_routes_stay_unlimited(rate_limits):
    rate_limits.limits.update({"auth": 1, "upload": 1, "llm": 1})
    _, h, _ = _account()
    for _ in range(20):
        assert client.get("/health").status_code == 200
        assert client.get("/auth/me", headers=h).status_code == 200


def test_sliding_window_frees_slots_as_time_passes():
    rl = RateLimiter()
    assert [rl.hit("k", 3, now=t) for t in (0.0, 1.0, 2.0)] == [0.0, 0.0, 0.0]
    assert rl.hit("k", 3, now=3.0) == pytest.approx(57.0)   # the first hit expires at t=60
    assert rl.hit("other", 3, now=3.0) == 0.0               # keys are independent
    assert rl.hit("k", 3, now=60.0) == 0.0                  # one slot is free again
    assert rl.hit("k", 3, now=60.5) == pytest.approx(0.5)


def test_forwarded_for_is_ignored_unless_proxies_are_trusted(rate_limits):
    assert settings.trust_proxy_headers is False
    for i in range(10):
        r = client.post("/auth/login", json={"email": _email(), "password": PASSWORD},
                        headers={"X-Forwarded-For": f"203.0.113.{i}"})
        assert r.status_code == 401
    # Rotating a spoofed header must not buy a fresh budget.
    _assert_429(client.post("/auth/login", json={"email": _email(), "password": PASSWORD},
                            headers={"X-Forwarded-For": "198.51.100.77"}))


# ---------- login: parity ----------

def test_unknown_email_and_wrong_password_give_the_same_response():
    _, _, known = _account()
    wrong_password = _login(known, "WrongPass123!")
    unknown_email = _login(_email(), "WrongPass123!")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json() == {"detail": "Incorrect email or password."}

    def comparable(r):
        return {k.lower(): v for k, v in r.headers.items() if k.lower() != "x-request-id"}

    assert comparable(wrong_password) == comparable(unknown_email)


def test_unknown_email_still_runs_a_full_password_verification(monkeypatch):
    _, _, known = _account()
    calls = []
    real = auth_router.verify_password

    def spy(password, stored):
        calls.append(stored)
        return real(password, stored)

    monkeypatch.setattr(auth_router, "verify_password", spy)
    _login(known, "WrongPass123!")
    _login(_email(), "WrongPass123!")
    assert len(calls) == 2, "exactly one verification per attempt, account or not"
    assert calls[1] == security.DUMMY_PASSWORD_HASH
    assert calls[0] != security.DUMMY_PASSWORD_HASH
    # the dummy is a real hash of the same shape and cost, and matches nothing guessable
    assert calls[1].count("$") == 1 and len(calls[1]) == len(calls[0])
    assert not security.verify_password("", security.DUMMY_PASSWORD_HASH)


def test_unknown_email_and_wrong_password_take_similar_time():
    _, _, known = _account()

    def fastest(email_factory):
        best = float("inf")
        for _ in range(5):
            email = email_factory()
            login_guard.reset()
            started = time.perf_counter()
            _login(email, "WrongPass123!")
            best = min(best, time.perf_counter() - started)
        return best

    wrong_password = fastest(lambda: known)
    unknown_email = fastest(_email)
    # Without the dummy verification the unknown-email path skips ~200k PBKDF2 rounds and is
    # tens of times faster. Generous bounds keep this stable on a busy machine.
    assert unknown_email > wrong_password * 0.4, (unknown_email, wrong_password)
    assert wrong_password > unknown_email * 0.4, (unknown_email, wrong_password)


def test_correct_login_still_works_and_response_shape_is_unchanged():
    uid, _, email = _account()
    r = _login(email)
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"token", "user"}
    assert body["user"]["id"] == uid and body["user"]["email"] == email


# ---------- login: lockout ----------

def test_repeated_failures_lock_the_login_with_429_and_retry_after():
    _, _, email = _account()
    for _ in range(settings.login_max_failures):
        assert _login(email, "WrongPass123!").status_code == 401
    retry_after = _assert_429(_login(email, "WrongPass123!"))
    assert retry_after <= settings.login_lockout_seconds
    # the right password does not get through while locked
    _assert_429(_login(email))
    login_guard.reset()
    assert _login(email).status_code == 200


def test_lockout_is_identical_for_an_unknown_email():
    _, _, known = _account()
    unknown = _email()
    known_codes = [_login(known, "WrongPass123!").status_code for _ in range(settings.login_max_failures + 1)]
    unknown_codes = [_login(unknown, "WrongPass123!").status_code for _ in range(settings.login_max_failures + 1)]
    assert known_codes == unknown_codes == [401] * settings.login_max_failures + [429]


def test_gmail_dot_variants_share_one_lockout():
    email = f"ab{uuid.uuid4().hex[:10]}@gmail.com"
    client.post("/auth/register", json={"name": "Dot Tester", "email": email, "password": PASSWORD})
    dotted = email[0] + "." + email[1:]
    for _ in range(settings.login_max_failures):
        _login(email, "WrongPass123!")
    _assert_429(_login(dotted, "WrongPass123!"))


def test_successful_login_clears_the_failure_count():
    _, _, email = _account()
    for _ in range(settings.login_max_failures - 1):
        assert _login(email, "WrongPass123!").status_code == 401
    assert _login(email).status_code == 200
    for _ in range(settings.login_max_failures - 1):
        assert _login(email, "WrongPass123!").status_code == 401
    assert _login(email).status_code == 200


def test_one_account_being_attacked_does_not_lock_other_accounts():
    _, _, victim = _account()
    _, _, bystander = _account()
    for _ in range(settings.login_max_failures + 1):
        _login(victim, "WrongPass123!")
    assert _login(bystander).status_code == 200


def test_backoff_doubles_and_is_capped_and_is_per_address():
    guard = LoginGuard()
    guard.max_failures, guard.base_seconds, guard.max_seconds = 3, 30, 200
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=0) == 0
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=1) == 0
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=2) == 30
    assert guard.retry_after("a@gmail.com", "1.1.1.1", now=12) == pytest.approx(20)
    assert guard.retry_after("a@gmail.com", "1.1.1.1", now=40) == 0
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=40) == 60
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=200) == 120
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=400) == 200  # capped
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=700) == 200
    # the same email from another address is not locked, so the real owner can still sign in
    assert guard.retry_after("a@gmail.com", "2.2.2.2", now=701) == 0
    guard.record_success("a@gmail.com", "1.1.1.1")
    assert guard.retry_after("a@gmail.com", "1.1.1.1", now=701) == 0
    assert guard.record_failure("a@gmail.com", "1.1.1.1", now=702) == 0


# ---------- JWT ----------

def test_new_tokens_carry_a_unique_jti_and_the_configured_lifetime():
    first = decode_access_token(create_access_token(7, "a@gmail.com"))
    second = decode_access_token(create_access_token(7, "a@gmail.com"))
    assert first["jti"] and second["jti"] and first["jti"] != second["jti"]
    assert len(first["jti"]) == 32
    assert first["sub"] == "7" and first["email"] == "a@gmail.com"
    assert first["exp"] - first["iat"] == settings.jwt_ttl_minutes * 60
    assert settings.jwt_ttl_minutes == 7 * 24 * 60, "default lifetime is unchanged (7 days)"


def test_ttl_can_be_set_per_token():
    payload = decode_access_token(create_access_token(7, "a@gmail.com", ttl_minutes=5))
    assert payload["exp"] - payload["iat"] == 300


def _old_format_token(user_id, email, **overrides):
    """Exactly what create_access_token produced before jti was added."""
    payload = {
        "sub": str(user_id),
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "iat": datetime.now(timezone.utc),
    }
    payload.update(overrides)
    return jwt.encode({k: v for k, v in payload.items() if v is not None}, SECRET_KEY, algorithm="HS256")


def test_tokens_issued_in_the_old_format_still_work():
    uid, _, email = _account()
    token = _old_format_token(uid, email)
    assert "jti" not in jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
    headers = {"Authorization": f"Bearer {token}"}
    me = client.get("/auth/me", headers=headers)
    assert me.status_code == 200 and me.json()["id"] == uid
    assert client.get(f"/report/{uid}", headers=headers).status_code == 200
    assert client.get("/profile", headers=headers).status_code == 200


def test_expired_tokens_are_rejected_in_both_formats():
    uid, _, email = _account()
    old = _old_format_token(uid, email, exp=datetime.now(timezone.utc) - timedelta(minutes=1))
    new = create_access_token(uid, email, ttl_minutes=-1)
    for token in (old, new):
        assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


@pytest.mark.parametrize("make", [
    lambda uid, email: jwt.encode({"sub": str(uid), "email": email,
                                   "exp": datetime.now(timezone.utc) + timedelta(days=1)},
                                  "some-other-secret-that-is-long-enough-000", algorithm="HS256"),
    lambda uid, email: jwt.encode({"sub": str(uid), "email": email}, SECRET_KEY, algorithm="HS256"),  # no exp
    lambda uid, email: _old_format_token(uid, email, sub=None),                                       # no sub
    lambda uid, email: _old_format_token(uid, email, sub="not-a-number"),
    lambda uid, email: jwt.encode({"sub": str(uid), "exp": datetime.now(timezone.utc) + timedelta(days=1)},
                                  None, algorithm="none"),
    lambda uid, email: "not.a.token",
    lambda uid, email: "",
])
def test_bad_tokens_get_401_never_500(make):
    uid, _, email = _account()
    r = client.get("/auth/me", headers={"Authorization": f"Bearer {make(uid, email)}"})
    assert r.status_code == 401
