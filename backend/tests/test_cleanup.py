from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db import cleanup_old_runs
from app.models_db import Base, Run


def test_cleanup_old_runs_deletes_expired_run(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'cleanup.db'}")
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    monkeypatch.setattr("app.db.SessionLocal", sessions)
    old_run = Run(
        id="old-run",
        created_at=datetime.now(timezone.utc) - timedelta(days=91),
        filename=None,
        source="json",
        n_rows=1,
        n_sites=1,
        high_count=0,
        elevated_count=0,
        normal_count=1,
        unusual_count=0,
        as_of_min=datetime.now(timezone.utc).date(),
        as_of_max=datetime.now(timezone.utc).date(),
        horizon_days=1,
        model_demo=True,
        model_trained_at=None,
        latency_ms=0,
        warnings=[],
    )
    with sessions.begin() as session:
        session.add(old_run)

    assert cleanup_old_runs(retention_days=90) == 1
    with sessions() as session:
        assert session.get(Run, "old-run") is None
    engine.dispose()
