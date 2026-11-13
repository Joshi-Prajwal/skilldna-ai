"""Activity log: one row per notable action, for audit and support.

    log_activity(db, user, "upload", {"source": "resume", "status": "processed"})

Rules this module guarantees:
  - It never raises. A logging problem must never fail the request it describes.
  - It never stores passwords, tokens or document text. `details` is cleaned first: values
    under sensitive keys are replaced, token-shaped strings are redacted, long strings are
    cut, and the whole thing is bounded in size.
  - A failed write cannot undo the caller's own pending work (it happens in a SAVEPOINT).

It does commit the session, so the row survives even when the request then fails (a failed
sign-in ends in an HTTP error). Call it after your own commit, or where nothing is pending.

The caller's IP address is taken from the current request (set by the middleware), so call
sites do not need to pass it.
"""
from contextvars import ContextVar

from sqlalchemy.orm import Session

from app.logging_config import REDACTED, SENSITIVE_FIELDS, log, redact
from app.models.db_models import ActivityLog

# Action names. Use these rather than free text so the log can be filtered reliably.
REGISTER = "register"
LOGIN_SUCCESS = "login_success"
LOGIN_FAILURE = "login_failure"
UPLOAD = "upload"
DELETE = "delete"            # DELETE /admin/users/{id}
REPORT_VIEW = "report_view"
MOCK_START = "mock_start"
MOCK_FINISH = "mock_finish"
INTERVIEW_START = "interview_start"
INTERVIEW_FINISH = "interview_finish"
ROLE_CHANGE = "role_change"              # promotion through ADMIN_EMAILS
ADMIN_USER_UPDATE = "admin_user_update"  # an admin changed a user's role or active state

# Set per request by app.middleware; None outside a request (scripts, tests calling services).
current_ip: ContextVar[str | None] = ContextVar("current_ip", default=None)

MAX_STRING = 200
MAX_ITEMS = 30
MAX_DEPTH = 4

# A key is sensitive if it is one of the logging module's names or contains one of these.
_SENSITIVE_PARTS = (
    "password", "passwd", "secret", "token", "authorization", "api_key", "apikey", "cookie",
    "raw_text", "cv_text", "resume_text", "document_text", "file_content", "file_bytes",
)


def _is_sensitive(key: str) -> bool:
    # "X-Api-Key", "api key" and "apiKey" must all match "api_key" / "apikey".
    key = key.lower().replace("-", "_").replace(" ", "_")
    return key in SENSITIVE_FIELDS or any(part in key for part in _SENSITIVE_PARTS)


def _clean(value, depth: int = 0):
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        value = redact(value)
        return value if len(value) <= MAX_STRING else value[:MAX_STRING] + "..."
    if depth >= MAX_DEPTH:
        return "[nested too deep]"
    if isinstance(value, dict):
        cleaned = {}
        for i, (key, item) in enumerate(value.items()):
            if i >= MAX_ITEMS:
                cleaned["..."] = f"{len(value) - MAX_ITEMS} more"
                break
            key = str(key)[:64]
            cleaned[key] = REDACTED if _is_sensitive(key) else _clean(item, depth + 1)
        return cleaned
    if isinstance(value, (list, tuple, set, frozenset)):
        items = list(value)
        cleaned = [_clean(item, depth + 1) for item in items[:MAX_ITEMS]]
        if len(items) > MAX_ITEMS:
            cleaned.append(f"... {len(items) - MAX_ITEMS} more")
        return cleaned
    if isinstance(value, (bytes, bytearray)):
        return f"[{len(value)} bytes]"
    return _clean(str(value), depth)


def clean_details(details) -> dict | None:
    """`details` made safe to store. Always a JSON-serialisable dict, or None."""
    if details is None:
        return None
    if not isinstance(details, dict):
        details = {"value": details}
    return _clean(details)


def _user_id(user) -> int | None:
    if user is None:
        return None
    if isinstance(user, int):
        return user
    return getattr(user, "id", None)


def log_activity(db: Session, user, action: str, details: dict | None = None, *, ip: str | None = None) -> None:
    """Record one action. `user` is a User, a user id, or None. Never raises."""
    saved = False
    try:
        address = ip or current_ip.get()
        entry = ActivityLog(
            user_id=_user_id(user),
            action=str(action)[:64],
            details=clean_details(details),
            ip=str(address)[:64] if address else None,
        )
        # SAVEPOINT: if this insert fails, only the insert is rolled back.
        with db.begin_nested():
            db.add(entry)
        saved = True
        db.commit()
    except Exception as exc:
        log.warning("activity_log_failed", extra={"action": str(action)[:64], "error_type": type(exc).__name__})
        if saved:
            # The insert worked and the commit failed, so the session's transaction is dead.
            try:
                db.rollback()
            except Exception:
                pass
