"""Alembic environment.

The database URL comes from app.config (DATABASE_URL), already normalised for PostgreSQL.
Code that runs migrations in-process (app.db_bootstrap, the tests) can override it with
``config.attributes["url"]`` and turn off Alembic's logging setup with
``config.attributes["configure_logging"] = False``.
"""
from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

from app.config import normalise_database_url, settings
from app.database import Base, engine_options
import app.models.db_models  # noqa: F401  (registers every table on Base.metadata)

config = context.config

if config.config_file_name and config.attributes.get("configure_logging", True):
    # disable_existing_loggers=False: never silence the application's own logger.
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def _url() -> str:
    return normalise_database_url(config.attributes.get("url") or settings.database_url)


def run_migrations_offline() -> None:
    """Render SQL without connecting: ``alembic upgrade head --sql``."""
    url = _url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        render_as_batch=url.startswith("sqlite"),
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    url = _url()
    engine = create_engine(url, poolclass=pool.NullPool, **engine_options(url, pooled=False))
    try:
        with engine.connect() as connection:
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                compare_type=True,
                # SQLite cannot ALTER most things in place; batch mode rebuilds the table instead.
                render_as_batch=connection.dialect.name == "sqlite",
            )
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
