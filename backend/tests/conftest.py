import pytest
from fastapi.testclient import TestClient
from fastapi import Response
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from datetime import datetime, timezone
from http.cookies import SimpleCookie
import secrets
from uuid import uuid4

from app.config import settings
from app.db import get_db
from app.main import app
from app.auth.passwords import hash_password
from app.auth.session import issue_session, session_cookie_name
from app.models_db import Base, User


class MemoryRedis:
    def __init__(self):
        self.windows = {}
        self.counters = {}

    def eval(self, _script, _nkeys, key, now, window, limit, member):
        now, window, limit = int(now), int(window), int(limit)
        values = [(score, item) for score, item in self.windows.get(key, []) if score > now - window]
        if len(values) >= limit:
            self.windows[key] = values
            return [0, max(1, values[0][0] + window - now)]
        values.append((now, member))
        self.windows[key] = values
        return [1, 0]

    def incr(self, key):
        self.counters[key] = self.counters.get(key, 0) + 1
        return self.counters[key]

    def expire(self, *_args):
        return True

    def delete(self, key):
        self.counters.pop(key, None)
        self.windows.pop(key, None)


@pytest.fixture
def test_database(tmp_path):
    test_engine = create_engine(
        f"sqlite:///{tmp_path / 'api-test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(test_engine)
    test_session = sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False)
    with test_session.begin() as db:
        db.add(User(
            id=str(uuid4()), email="test@example.com", password_hash=hash_password("TestPassword!2026"),
            role="user", status="active", token_version=0, created_at=datetime.now(timezone.utc),
        ))
    yield test_session
    test_engine.dispose()


@pytest.fixture
def client(test_database, monkeypatch):
    from app.auth import ratelimit
    from app import main as main_module
    memory_redis = MemoryRedis()
    monkeypatch.setattr(ratelimit, "redis_client", lambda: memory_redis)
    monkeypatch.setattr(settings, "email_provider", "console")
    monkeypatch.setattr(settings, "jwt_secret", secrets.token_urlsafe(48))
    monkeypatch.setattr(settings, "super_admin_email", "root@example.com")
    monkeypatch.setattr(main_module, "cleanup_old_runs", lambda: 0)

    def override_get_db():
        session = test_database()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app, headers={"X-Requested-With": "perwer"}) as test_client:
            with test_database() as db:
                user = db.query(User).filter_by(email="test@example.com").one()
                session_response = Response()
                issue_session(user, session_response)
            cookie = SimpleCookie(session_response.headers["set-cookie"])[session_cookie_name()].value
            test_client.cookies.set(session_cookie_name(), cookie)
            test_client.test_database = test_database
            yield test_client
    finally:
        app.dependency_overrides.clear()
