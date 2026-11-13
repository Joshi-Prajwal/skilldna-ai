"""Production must refuse to start with a weak secret or wildcard CORS. Development may fall back."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

from app.config import DEV_CORS_ORIGINS, DEV_SECRET_KEY, ConfigError, load_settings

BACKEND = Path(__file__).resolve().parent.parent
STRONG = "k" * 48
ORIGIN = "https://skilldna.example.com"


def _prod(**overrides):
    env = {"ENV": "production", "SECRET_KEY": STRONG, "CORS_ORIGINS": ORIGIN}
    env.update(overrides)
    return {k: v for k, v in env.items() if v is not None}


# ---------- SECRET_KEY ----------

def test_production_refuses_a_missing_secret():
    with pytest.raises(ConfigError, match="SECRET_KEY is not set"):
        load_settings(_prod(SECRET_KEY=None))
    with pytest.raises(ConfigError, match="SECRET_KEY is not set"):
        load_settings(_prod(SECRET_KEY="   "))


def test_production_refuses_a_short_secret():
    with pytest.raises(ConfigError, match="at least 32"):
        load_settings(_prod(SECRET_KEY="x" * 31))


def test_production_refuses_the_development_default_secret():
    assert len(DEV_SECRET_KEY) >= 32, "the default is long enough that only the explicit check catches it"
    with pytest.raises(ConfigError, match="development default"):
        load_settings(_prod(SECRET_KEY=DEV_SECRET_KEY))


def test_production_accepts_a_strong_secret_and_explicit_origins():
    s = load_settings(_prod(CORS_ORIGINS=f"{ORIGIN}, https://other.example.com/"))
    assert s.is_production
    assert s.secret_key == STRONG
    assert s.cors_origins == (ORIGIN, "https://other.example.com")


def test_prod_alias_is_also_production():
    with pytest.raises(ConfigError):
        load_settings({"ENV": "prod"})
    with pytest.raises(ConfigError):
        load_settings({"ENV": " Production "})


def test_development_falls_back_with_a_loud_warning():
    with pytest.warns(RuntimeWarning, match="SECRET_KEY is not set"):
        s = load_settings({})
    assert not s.is_production
    assert s.secret_key == DEV_SECRET_KEY


def test_development_warns_about_a_weak_secret_but_starts():
    with pytest.warns(RuntimeWarning, match="weak"):
        assert load_settings({"SECRET_KEY": "short"}).secret_key == "short"


# ---------- CORS ----------

@pytest.mark.parametrize("origins", ["*", f"{ORIGIN},*", "https://*.example.com"])
def test_production_refuses_wildcard_cors(origins):
    with pytest.raises(ConfigError, match=r'must not contain "\*"'):
        load_settings(_prod(CORS_ORIGINS=origins))


def test_production_refuses_missing_cors_origins():
    with pytest.raises(ConfigError, match="CORS_ORIGINS is not set"):
        load_settings(_prod(CORS_ORIGINS=None))


def test_development_default_cors_is_an_explicit_local_list():
    s = load_settings({"SECRET_KEY": STRONG})
    assert s.cors_origins == DEV_CORS_ORIGINS
    assert "*" not in s.cors_origins
    assert "http://localhost:5173" in s.cors_origins


def test_development_wildcard_cors_is_allowed_only_with_a_warning():
    with pytest.warns(RuntimeWarning, match="any website"):
        assert load_settings({"SECRET_KEY": STRONG, "CORS_ORIGINS": "*"}).cors_origins == ("*",)


# ---------- other values ----------

def test_defaults_and_overrides():
    s = load_settings({"SECRET_KEY": STRONG})
    assert s.max_upload_bytes == 10 * 1024 * 1024
    assert s.max_pdf_pages == 15
    assert s.jwt_ttl_minutes == 7 * 24 * 60
    assert s.rate_limit_enabled is True and s.rate_limit_auth_per_minute == 10
    assert s.trust_proxy_headers is False
    s = load_settings({"SECRET_KEY": STRONG, "MAX_UPLOAD_MB": "2", "MAX_PDF_PAGES": "3",
                       "JWT_TTL_MINUTES": "30", "RATE_LIMIT_ENABLED": "0", "TRUST_PROXY_HEADERS": "1"})
    assert (s.max_upload_bytes, s.max_pdf_pages, s.jwt_ttl_minutes) == (2 * 1024 * 1024, 3, 30)
    assert s.rate_limit_enabled is False and s.trust_proxy_headers is True


@pytest.mark.parametrize("name,value", [("MAX_UPLOAD_MB", "lots"), ("MAX_PDF_PAGES", "0"), ("JWT_TTL_MINUTES", "-5")])
def test_nonsense_numbers_are_refused(name, value):
    with pytest.raises(ConfigError, match=name):
        load_settings({"SECRET_KEY": STRONG, name: value})


# ---------- the real start-up path ----------

def _start(tmp_path, **env_overrides):
    env = dict(os.environ)
    env.update({"ENV": "production", "SECRET_KEY": STRONG, "CORS_ORIGINS": ORIGIN,
                "DATABASE_URL": f"sqlite:///{(tmp_path / 'boot.db').as_posix()}"})
    env.update(env_overrides)
    return subprocess.run([sys.executable, "-W", "ignore", "-c", "import app.main"],
                          cwd=BACKEND, env=env, capture_output=True, text=True, timeout=120)


def test_app_refuses_to_start_in_production_with_a_weak_secret(tmp_path):
    result = _start(tmp_path, SECRET_KEY="too-short")
    assert result.returncode != 0
    assert "ConfigError" in result.stderr and "SECRET_KEY" in result.stderr
    assert "too-short" not in result.stderr, "the refused secret must not be echoed"


def test_app_refuses_to_start_in_production_with_the_dev_default_secret(tmp_path):
    result = _start(tmp_path, SECRET_KEY=DEV_SECRET_KEY)
    assert result.returncode != 0 and "development default" in result.stderr


def test_app_refuses_to_start_in_production_with_wildcard_cors(tmp_path):
    result = _start(tmp_path, CORS_ORIGINS="*")
    assert result.returncode != 0
    assert "ConfigError" in result.stderr and "CORS_ORIGINS" in result.stderr


def test_app_starts_in_production_with_a_safe_config(tmp_path):
    result = _start(tmp_path)
    assert result.returncode == 0, result.stderr
