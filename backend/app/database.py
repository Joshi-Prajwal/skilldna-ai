"""
Database setup.

SQLite for local development and tests (zero config), PostgreSQL in production. The URL
comes from app.config, which turns ``postgres://`` and ``postgresql://`` into
``postgresql+psycopg://``.

Schema changes are Alembic migrations (backend/migrations). See app/db_bootstrap.py for
how and when they are applied.
"""
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base

from app.config import settings

DATABASE_URL = settings.database_url


def engine_options(url: str, pooled: bool = True) -> dict:
    """create_engine keyword arguments for a database URL."""
    if url.startswith("sqlite"):
        return {"connect_args": {"check_same_thread": False}}
    if url.startswith("postgresql"):
        options: dict = {
            # No server-side prepared statements. Connection poolers in transaction mode
            # (Supabase's pooled connection string, PgBouncer) hand each statement to a
            # different server connection, where a prepared statement does not exist.
            "connect_args": {"prepare_threshold": None},
        }
        if pooled:
            # Drop connections the server or pooler closed while they sat idle.
            options.update(pool_pre_ping=True, pool_recycle=1800)
        return options
    return {}


engine = create_engine(DATABASE_URL, **engine_options(DATABASE_URL))
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_connection() -> bool:
    """True if the database answers a trivial query. Used by /health."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
