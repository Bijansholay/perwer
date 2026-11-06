"""SQLAlchemy engine/session setup for SQLite and PostgreSQL."""

from __future__ import annotations

from collections.abc import Generator
from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine, event, delete
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings
from app.models_db import Run

_database_url = settings.sqlalchemy_database_url
_engine_options = {"pool_pre_ping": True}
if _database_url.startswith("sqlite"):
    _engine_options["connect_args"] = {"check_same_thread": False}

engine = create_engine(_database_url, **_engine_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


if _database_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(connection, _record):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def get_db() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def cleanup_old_runs(retention_days: int | None = None) -> int:
    """Delete runs older than the configured retention window and return the count."""
    days = settings.retention_days if retention_days is None else retention_days
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    with SessionLocal.begin() as session:
        result = session.execute(delete(Run).where(Run.created_at < cutoff))
        return int(result.rowcount or 0)
