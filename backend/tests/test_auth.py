from datetime import datetime, timezone
from uuid import uuid4

from fastapi import Response
from sqlalchemy import select

from app.auth.passwords import verify_password
from app.auth.session import issue_session, session_cookie_name
from app.auth.tokens import create_one_time_token
from app.models_db import OneTimeToken, User


def _make_user(test_database, *, email, status, role="user", password=None):
    with test_database.begin() as db:
        user = User(
            id=str(uuid4()), email=email, password_hash=password,
            status=status, role=role, token_version=0,
            created_at=datetime.now(timezone.utc),
        )
        db.add(user)
        db.flush()
        user_id = user.id
    with test_database() as db:
        user = db.get(User, user_id)
        response = Response()
        issue_session(user, response)
        from http.cookies import SimpleCookie
        cookie = SimpleCookie(response.headers["set-cookie"])[session_cookie_name()].value
    return user_id, cookie


def test_signup_request_is_generic_and_creates_pending_user(client):
    first = client.post("/api/v1/auth/signup-request", json={"email": " New.User@Example.com "})
    second = client.post("/api/v1/auth/signup-request", json={"email": "new.user@example.com"})

    assert first.status_code == second.status_code == 202
    assert first.json() == second.json()
    with client.test_database() as db:
        user = db.scalar(select(User).where(User.email == "new.user@example.com"))
        assert user.status == "pending"
        assert user.password_hash is None


def test_login_sets_fixed_http_only_cookie_and_me_reports_user(client):
    response = client.post("/api/v1/auth/login", json={"email": "TEST@example.com", "password": "TestPassword!2026"})

    assert response.status_code == 200, response.text
    assert response.json()["user"]["email"] == "test@example.com"
    assert response.json()["expires_at"]
    cookie_header = response.headers["set-cookie"].lower()
    assert "httponly" in cookie_header
    assert "samesite=strict" in cookie_header
    assert "max-age=259200" in cookie_header
    assert client.get("/api/v1/auth/me").json()["user"]["email"] == "test@example.com"


def test_login_failures_are_generic_for_unknown_and_inactive_users(client, test_database):
    _make_user(test_database, email="pending@example.com", status="pending")
    unknown = client.post("/api/v1/auth/login", json={"email": "unknown@example.com", "password": "wrong-password"})
    pending = client.post("/api/v1/auth/login", json={"email": "pending@example.com", "password": "wrong-password"})
    assert unknown.status_code == pending.status_code == 401
    assert unknown.json() == pending.json()
    assert unknown.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_setup_token_activates_approved_user_once(client, test_database):
    user_id, _ = _make_user(test_database, email="approved@example.com", status="approved")
    with test_database.begin() as db:
        user = db.get(User, user_id)
        _token, raw_token = create_one_time_token(db, user, "setup")

    body = {"token": raw_token, "password": "NewStrongPassword!2026"}
    first = client.post("/api/v1/auth/set-password", json=body)
    second = client.post("/api/v1/auth/set-password", json=body)
    assert first.status_code == 204
    assert second.status_code == 400
    assert second.json()["error"]["code"] == "TOKEN_INVALID"
    with test_database() as db:
        user = db.get(User, user_id)
        assert user.status == "active"
        assert verify_password(user.password_hash, body["password"])


def test_weak_password_is_rejected(client, test_database):
    user_id, _ = _make_user(test_database, email="weak@example.com", status="approved")
    with test_database.begin() as db:
        user = db.get(User, user_id)
        _token, raw_token = create_one_time_token(db, user, "setup")
    response = client.post("/api/v1/auth/set-password", json={"token": raw_token, "password": "password"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "WEAK_PASSWORD"


def test_session_version_revokes_existing_cookie(client, test_database):
    with test_database.begin() as db:
        user = db.scalar(select(User).where(User.email == "test@example.com"))
        user.token_version += 1
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "SESSION_EXPIRED"


def test_logout_clears_cookie(client):
    response = client.post("/api/v1/auth/logout")
    assert response.status_code == 204
    assert "max-age=0" in response.headers["set-cookie"].lower()


def test_csrf_header_is_required(client):
    response = client.post(
        "/api/v1/auth/signup-request",
        json={"email": "csrf@example.com"},
        headers={"X-Requested-With": "wrong"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_FAILED"


def test_csrf_rejects_foreign_origin(client):
    response = client.post(
        "/api/v1/auth/signup-request",
        json={"email": "csrf-origin@example.com"},
        headers={"Origin": "https://attacker.example"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_FAILED"


def test_sixth_login_attempt_is_rate_limited(client):
    responses = [client.post(
        "/api/v1/auth/login",
        json={"email": "guess@example.com", "password": "wrong-password"},
    ) for _ in range(6)]
    assert all(response.status_code == 401 for response in responses[:5])
    assert responses[5].status_code == 429
    assert responses[5].headers.get("Retry-After")


def test_admin_routes_require_admin_role(client, test_database):
    response = client.get("/api/v1/admin/signup-requests")
    assert response.status_code == 403
    admin_id, admin_cookie = _make_user(
        test_database, email="admin@example.com", status="active", role="admin", password="AdminPassword!2026"
    )
    client.cookies.set(session_cookie_name(), admin_cookie)
    response = client.get("/api/v1/admin/signup-requests?status=pending")
    assert response.status_code == 200, response.text
    assert "requests" in response.json()
    forbidden = client.post("/api/v1/admin/admins", json={"email": "new-admin@example.com"})
    assert forbidden.status_code == 403


def test_configured_super_admin_can_create_admin(client, test_database):
    _root_id, root_cookie = _make_user(
        test_database, email="root@example.com", status="active", role="super_admin", password="RootPassword!2026"
    )
    client.cookies.set(session_cookie_name(), root_cookie)
    response = client.post("/api/v1/admin/admins", json={"email": "new-admin@example.com"})
    assert response.status_code == 200, response.text
    assert response.json()["role"] == "admin"
    with test_database() as db:
        created = db.scalar(select(User).where(User.email == "new-admin@example.com"))
        token = db.scalar(select(OneTimeToken).where(OneTimeToken.user_id == created.id, OneTimeToken.purpose == "setup"))
        assert created.status == "approved"
        assert created.password_hash is None
        assert token is not None


def test_redis_failure_fails_closed_for_auth(client, monkeypatch):
    from redis.exceptions import RedisError
    from app.auth import ratelimit

    class BrokenRedis:
        def eval(self, *_args):
            raise RedisError("redis offline")

    monkeypatch.setattr(ratelimit, "redis_client", lambda: BrokenRedis())
    response = client.post("/api/v1/auth/signup-request", json={"email": "offline@example.com"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "RATE_LIMIT_UNAVAILABLE"


def test_model_card_is_admin_only(client, test_database, monkeypatch):
    from app.routers import model

    monkeypatch.setattr(model, "load_artifact", lambda: {"card": {"name": "test model"}, "demo": False})
    _user_id, user_cookie = _make_user(
        test_database, email="analyst@example.com", status="active", password="UserPassword!2026"
    )
    client.cookies.set(session_cookie_name(), user_cookie)
    assert client.get("/api/v1/model/card").status_code == 403
    assert client.get("/api/v1/runs").status_code == 200

    _admin_id, admin_cookie = _make_user(
        test_database, email="admin@example.com", status="active", role="admin", password="AdminPassword!2026"
    )
    client.cookies.set(session_cookie_name(), admin_cookie)
    assert client.get("/api/v1/model/card").status_code == 200
