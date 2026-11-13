"""Structured (JSON) logging that cannot leak secrets.

All application code logs through one logger, ``log`` (named "skilldna"). A filter on that
logger rewrites every record before any handler sees it:
  - extra fields with a sensitive name (password, token, raw_text, ...) become "[REDACTED]"
  - bearer tokens, JWT-shaped strings and ``password=...`` style pairs inside the message
    are replaced
  - very long strings are truncated, so a whole document can never end up in a log line

Request bodies and uploaded text are never passed to the logger in the first place; the
filter is the safety net for mistakes.
"""
import json
import logging
import re
import sys
from datetime import datetime, timezone

from app.config import settings

LOGGER_NAME = "skilldna"
REDACTED = "[REDACTED]"
MAX_FIELD_LENGTH = 500

SENSITIVE_FIELDS = {
    "password", "passwd", "new_password", "hashed_password", "secret", "secret_key",
    "token", "access_token", "authorization", "api_key", "jwt", "cookie",
    "raw_text", "cv_text", "resume_text", "document_text", "body", "answer", "message_text",
}

_PATTERNS = [
    (re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]+"), "Bearer " + REDACTED),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}"), REDACTED),
    (re.compile(
        r"(?i)\b(pass(?:word|wd)?|secret(?:_key)?|token|api[_-]?key|authorization)\b"
        r"(\"?\s*[:=]\s*\"?)[^\s\",;&}]+"),
     r"\1\2" + REDACTED),
]

_STANDARD_ATTRS = set(vars(logging.LogRecord("", 0, "", 0, "", (), None))) | {"message", "asctime", "taskName"}


def redact(text: str) -> str:
    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    if len(text) > MAX_FIELD_LENGTH:
        text = text[:MAX_FIELD_LENGTH] + f"... [truncated {len(text) - MAX_FIELD_LENGTH} chars]"
    return text


def _clean(key: str, value):
    if key.lower() in SENSITIVE_FIELDS:
        return REDACTED
    if isinstance(value, str):
        return redact(value)
    if isinstance(value, dict):
        return {k: _clean(str(k), v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_clean(key, v) for v in value]
    return value


class RedactingFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
        except Exception:
            message = str(record.msg)
        record.msg = redact(message)
        record.args = ()
        for key in list(vars(record)):
            if key not in _STANDARD_ATTRS:
                setattr(record, key, _clean(key, getattr(record, key)))
        if record.exc_info:
            # Keep the exception type only: messages and tracebacks can quote user input.
            exc_type = record.exc_info[0]
            record.error_type = exc_type.__name__ if exc_type else None
            record.exc_info = None
            record.exc_text = None
        return True


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "ts": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "event": record.getMessage(),
        }
        for key, value in vars(record).items():
            if key not in _STANDARD_ATTRS and value is not None:
                entry[key] = value
        return json.dumps(entry, default=str, ensure_ascii=False)


log = logging.getLogger(LOGGER_NAME)
_configured = False


def configure_logging() -> logging.Logger:
    """Idempotent. Attaches the redacting filter and one JSON handler on stderr."""
    global _configured
    if _configured:
        return log
    log.setLevel(getattr(logging, settings.log_level, logging.INFO))
    log.addFilter(RedactingFilter())
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(JsonFormatter())
    log.addHandler(handler)
    _configured = True
    return log


configure_logging()
