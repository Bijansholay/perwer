"""Short-lived JWT cookie sessions with per-request account revocation checks."""

from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from fastapi import Response

from app.config import settings
from app.models_db import User

SESSION_TTL_SECONDS = 259_200


def _keyring() -> dict[str, str]:
    try:
        previous = json.loads(settings.jwt_keyring or "{}")
    except json.JSONDecodeError as exc:
        raise RuntimeError("JWT_KEYRING must be a JSON object mapping key ids to secrets.") from exc
    if not isinstance(previous, dict) or any(not isinstance(k, str) or not isinstance(v, str) for k, v in previous.items()):
        raise RuntimeError("JWT_KEYRING must be a JSON object mapping key ids to secrets.")
    keys = {str(k): str(v) for k, v in previous.items()}
    keys[settings.jwt_kid] = settings.jwt_secret
    return keys


def validate_auth_settings() -> None:
    if settings.session_days != 3:
        raise RuntimeError("SESSION_DAYS must remain 3; sessions have a fixed three-day lifetime.")
    keys = _keyring()
    if any(len(value.encode("utf-8")) < 32 for value in keys.values()):
        raise RuntimeError("Set JWT_SECRET and every JWT_KEYRING secret to random values of at least 32 bytes.")
    super_admin_email = settings.super_admin_email.strip().casefold()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", super_admin_email):
        raise RuntimeError("Set SUPER_ADMIN_EMAIL to the primary administrator's email address.")
    if settings.email_provider.lower() == "resend" and (not settings.resend_api_key or not settings.mail_from):
        raise RuntimeError("Set RESEND_API_KEY and MAIL_FROM when EMAIL_PROVIDER=resend.")
    if settings.app_env.lower() == "production":
        if not settings.cookie_secure:
            raise RuntimeError("COOKIE_SECURE must be true in production.")
        if not settings.allowed_origin_list or any("localhost" in origin or "127.0.0.1" in origin for origin in settings.allowed_origin_list):
            raise RuntimeError("Set ALLOWED_ORIGINS to the deployed frontend origins in production.")


def session_cookie_name() -> str:
    return "__Host-pw_session" if settings.cookie_secure else "pw_session"


def issue_session(user: User, response: Response) -> str:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(seconds=SESSION_TTL_SECONDS)
    claims = {
        "sub": user.id,
        "role": user.role,
        "ver": user.token_version,
        "jti": str(uuid4()),
        "iat": int(now.timestamp()),
        "nbf": int(now.timestamp()),
        "exp": int(expires.timestamp()),
    }
    token = jwt.encode(claims, settings.jwt_secret, algorithm="HS256", headers={"kid": settings.jwt_kid, "typ": "JWT"})
    response.set_cookie(
        key=session_cookie_name(), value=token, max_age=SESSION_TTL_SECONDS,
        expires=SESSION_TTL_SECONDS, path="/", secure=settings.cookie_secure,
        httponly=True, samesite="strict",
    )
    return expires.isoformat().replace("+00:00", "Z")


def clear_session(response: Response) -> None:
    response.delete_cookie(
        key=session_cookie_name(), path="/", secure=settings.cookie_secure,
        httponly=True, samesite="strict",
    )


def decode_session(raw_token: str) -> dict:
    header = jwt.get_unverified_header(raw_token)
    if header.get("alg") != "HS256" or header.get("typ") != "JWT":
        raise jwt.InvalidTokenError("Unexpected JWT header")
    kid = header.get("kid")
    key = _keyring().get(kid)
    if key is None:
        raise jwt.InvalidTokenError("Unknown signing key")
    return jwt.decode(
        raw_token,
        key,
        algorithms=["HS256"],
        options={"require": ["exp", "iat", "nbf", "sub", "ver", "jti", "role"]},
        leeway=30,
    )
