"""Column types shared by the models."""
from datetime import datetime, timezone

from sqlalchemy import DateTime
from sqlalchemy.types import TypeDecorator


class UTCDateTime(TypeDecorator):
    """A point in time. Always timezone-aware UTC in Python, on every database.

    PostgreSQL stores it as ``TIMESTAMP WITH TIME ZONE``. SQLite has no timezone support and
    stores the UTC wall-clock time, so values read back from it get UTC attached.

    Why not a plain ``DateTime``: writing an aware value into a timezone-less PostgreSQL
    column makes the server convert it to the *session's* time zone first, so the stored
    value silently depends on how the connection happens to be configured.

    A naive value passed in is taken to be UTC (that is what the app always stored).
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if not isinstance(value, datetime):
            raise TypeError(f"UTCDateTime needs a datetime, got {type(value).__name__}")
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
