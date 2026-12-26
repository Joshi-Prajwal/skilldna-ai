"""Small in-memory rate limiter and login backoff.

Good for one process. With several workers each process counts separately, so the effective
limit is multiplied by the worker count; put a shared store (Redis) or the reverse proxy's
limiter in front if that matters.

Use as a route dependency:

    @router.post("/login", dependencies=[Depends(rate_limit("auth"))])

Tests: ``limiter.enabled = False`` turns it off, ``limiter.reset()`` and
``login_guard.reset()`` clear all counters. ``RATE_LIMIT_ENABLED=0`` disables it at start-up.
"""
import math
import threading
import time
from collections import deque

from fastapi import HTTPException, Request

from app.config import settings
from app.logging_config import log
from app.utils.security import decode_access_token

WINDOW_SECONDS = 60
MAX_TRACKED_KEYS = 50_000


def client_ip(request: Request) -> str:
    """The caller's address. X-Forwarded-For is honoured only when TRUST_PROXY_HEADERS is on,
    because without a proxy in front the header is whatever the client chose to send."""
    if settings.trust_proxy_headers:
        if settings.client_ip_header:
            given = request.headers.get(settings.client_ip_header, "").strip()
            if given:
                return given
        forwarded = request.headers.get("x-forwarded-for", "")
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "unknown"


def _caller(request: Request) -> str:
    """The signed-in user when the request carries a valid token, otherwise the IP."""
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        payload = decode_access_token(auth.split(" ", 1)[1].strip())
        if payload and payload.get("sub"):
            return f"user:{payload['sub']}"
    return f"ip:{client_ip(request)}"


class RateLimiter:
    """Sliding window: at most ``limit`` hits per key in any ``window`` seconds."""

    def __init__(self) -> None:
        self.enabled = settings.rate_limit_enabled
        self.limits = {
            "auth": settings.rate_limit_auth_per_minute,
            "upload": settings.rate_limit_upload_per_minute,
            "llm": settings.rate_limit_llm_per_minute,
            "demo": settings.rate_limit_demo_per_minute,
        }
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def hit(self, key: str, limit: int, window: float = WINDOW_SECONDS, now: float | None = None) -> float:
        """Record one request. Returns 0 if allowed, otherwise the seconds until a slot frees up."""
        now = time.monotonic() if now is None else now
        with self._lock:
            if len(self._hits) > MAX_TRACKED_KEYS:
                self._prune(now, window)
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= window:
                hits.popleft()
            if len(hits) >= limit:
                return max(window - (now - hits[0]), 0.001)
            hits.append(now)
            return 0.0

    def _prune(self, now: float, window: float) -> None:
        for key in [k for k, hits in self._hits.items() if not hits or now - hits[-1] >= window]:
            del self._hits[key]


limiter = RateLimiter()


def too_many_requests(retry_after: float, detail: str) -> HTTPException:
    seconds = max(1, math.ceil(retry_after))
    return HTTPException(status_code=429, detail=detail, headers={"Retry-After": str(seconds)})


def rate_limit(bucket: str, by: str = "caller"):
    """Dependency factory. ``by="ip"`` keys on the address (sign-in routes), the default keys
    on the signed-in user and falls back to the address for anonymous callers."""

    def dependency(request: Request) -> None:
        if not limiter.enabled:
            return
        who = f"ip:{client_ip(request)}" if by == "ip" else _caller(request)
        retry_after = limiter.hit(f"{bucket}:{who}", limiter.limits[bucket])
        if retry_after:
            log.warning("rate_limited", extra={"bucket": bucket, "caller": who, "path": request.url.path})
            raise too_many_requests(retry_after, "Too many requests. Please wait a moment and try again.")

    return dependency


class LoginGuard:
    """Backoff after repeated failed logins for the same email from the same address.

    Keyed on both so that someone hammering a victim's email from elsewhere cannot lock the
    victim out of their own connection. Unknown emails are tracked exactly like real ones, so
    the lockout does not reveal whether an account exists.
    """

    def __init__(self) -> None:
        self.max_failures = settings.login_max_failures
        self.base_seconds = settings.login_lockout_seconds
        self.max_seconds = settings.login_lockout_max_seconds
        self._state: dict[tuple[str, str], tuple[int, float]] = {}  # key -> (failures, locked_until)
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._state.clear()

    def retry_after(self, email: str, ip: str, now: float | None = None) -> float:
        """Seconds the caller still has to wait, or 0 if a login attempt is allowed."""
        now = time.monotonic() if now is None else now
        with self._lock:
            _, locked_until = self._state.get((email, ip), (0, 0.0))
            return max(locked_until - now, 0.0)

    def record_failure(self, email: str, ip: str, now: float | None = None) -> float:
        """Count a failed attempt. Returns the lockout it triggered in seconds (0 if none)."""
        now = time.monotonic() if now is None else now
        with self._lock:
            if len(self._state) > MAX_TRACKED_KEYS:
                self._state = {k: v for k, v in self._state.items() if v[1] > now}
            failures = self._state.get((email, ip), (0, 0.0))[0] + 1
            lockout = 0.0
            if failures >= self.max_failures:
                doublings = min(failures - self.max_failures, 16)
                lockout = float(min(self.base_seconds * (2 ** doublings), self.max_seconds))
            self._state[(email, ip)] = (failures, now + lockout)
            return lockout

    def record_success(self, email: str, ip: str) -> None:
        with self._lock:
            self._state.pop((email, ip), None)


login_guard = LoginGuard()
