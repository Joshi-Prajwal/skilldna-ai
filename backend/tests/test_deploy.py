"""What a free host needs from the backend: its port, one worker, a cheap health check and an
address for each caller that the caller cannot make up."""
import dataclasses
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request

from app import main
from app.config import load_settings
from app.services import rate_limit

ROOT = Path(__file__).resolve().parents[2]
client = TestClient(main.app)


def _request(**headers):
    raw = [(k.replace("_", "-").encode(), v.encode()) for k, v in headers.items()]
    return Request({"type": "http", "headers": raw, "client": ("10.0.0.9", 1234)})


def _proxy(monkeypatch, **fields):
    monkeypatch.setattr(rate_limit, "settings", dataclasses.replace(rate_limit.settings, **fields))


def test_the_named_header_wins_over_a_forged_forwarded_for(monkeypatch):
    _proxy(monkeypatch, trust_proxy_headers=True, client_ip_header="cf-connecting-ip")
    request = _request(x_forwarded_for="1.2.3.4, 9.9.9.9", cf_connecting_ip="9.9.9.9")
    assert rate_limit.client_ip(request) == "9.9.9.9"
    assert rate_limit.client_ip(_request(x_forwarded_for="1.2.3.4")) == "1.2.3.4"  # header absent


def test_no_header_is_believed_without_a_trusted_proxy(monkeypatch):
    _proxy(monkeypatch, trust_proxy_headers=False, client_ip_header="cf-connecting-ip")
    assert rate_limit.client_ip(_request(cf_connecting_ip="1.2.3.4")) == "10.0.0.9"


@pytest.fixture
def health(monkeypatch):
    asked = []
    answers = [True]

    def check():
        asked.append(1)
        return answers[0]

    monkeypatch.setattr(main, "check_connection", check)
    monkeypatch.setattr(main, "_database_ok_at", None)

    def cache(seconds):
        monkeypatch.setattr(main, "settings", dataclasses.replace(main.settings, health_db_cache_seconds=seconds))

    return asked, answers, cache


def test_health_asks_the_database_every_time_by_default(health):
    asked, _, cache = health
    cache(0)
    assert [client.get("/health").status_code for _ in range(3)] == [200, 200, 200]
    assert len(asked) == 3


def test_health_can_trust_a_good_answer_but_never_a_bad_one(health):
    asked, answers, cache = health
    cache(3600)
    answers[0] = False
    assert [client.get("/health").status_code for _ in range(2)] == [503, 503]
    answers[0] = True
    assert [client.get("/health").status_code for _ in range(3)] == [200, 200, 200]
    assert len(asked) == 3


def test_new_settings_default_to_the_old_behaviour():
    settings = load_settings({})
    assert (settings.client_ip_header, settings.health_db_cache_seconds) == ("", 0)
    assert load_settings({"HEALTH_DB_CACHE_SECONDS": "0"}).health_db_cache_seconds == 0


def test_the_container_migrates_uses_the_hosts_port_and_runs_one_worker():
    command = (ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8").split("CMD", 1)[1]
    assert command.index("app.db_bootstrap") < command.index("uvicorn")
    assert "--port ${PORT:-8000}" in command and "--workers 1" in command


def test_the_blueprint_holds_no_secret():
    yaml = pytest.importorskip("yaml")
    service = yaml.safe_load((ROOT / "render.yaml").read_text(encoding="utf-8"))["services"][0]
    assert service["healthCheckPath"] == "/health" and service["plan"] == "free"
    values = {item["key"]: item for item in service["envVars"]}
    for key in ("SECRET_KEY", "DATABASE_URL", "CORS_ORIGINS", "ADMIN_EMAILS", "DEMO_MODE",
                "GITHUB_TOKEN", "ANTHROPIC_API_KEY"):
        assert values[key] == {"key": key, "sync": False}
    assert values["ENV"]["value"] == "production" and values["TRUST_PROXY_HEADERS"]["value"] == "1"
