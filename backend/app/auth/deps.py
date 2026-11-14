"""Session, CSRF, and administrator authorization dependencies."""

from __future__ import annotations

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.auth.session import decode_session, session_cookie_name
from app.config import settings
from app.db import get_db
from app.models_db import User
from app.validation import APIError


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(session_cookie_name())
    if not token:
        raise APIError(401, "NOT_AUTHENTICATED", "Sign in to continue.")
    try:
        claims = decode_session(token)
        subject = claims.get("sub")
        version = claims.get("ver")
        role = claims.get("role")
        if not isinstance(subject, str) or not subject or type(version) is not int or not isinstance(role, str):
            raise ValueError("Malformed session claims")
    except Exception as exc:
        raise APIError(401, "SESSION_EXPIRED", "Your session is invalid or has expired.") from exc
    user = db.get(User, subject)
    if (
        user is None
        or user.status != "active"
        or version != user.token_version
        or role != user.role
    ):
        raise APIError(401, "SESSION_EXPIRED", "Your session is invalid or has expired.")
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role not in {"admin", "super_admin"}:
        raise APIError(403, "FORBIDDEN", "Administrator access is required.")
    if user.role == "super_admin" and user.email != settings.super_admin_email.strip().casefold():
        raise APIError(403, "FORBIDDEN", "This account is not the configured super administrator.")
    return user


def require_super_admin(user: User = Depends(require_admin)) -> User:
    if user.role != "super_admin" or user.email != settings.super_admin_email.strip().casefold():
        raise APIError(403, "FORBIDDEN", "Super administrator access is required.")
    return user


def csrf_guard(request: Request) -> None:
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    if request.headers.get("x-requested-with") != "perwer":
        raise APIError(403, "CSRF_FAILED", "The request could not be verified.")
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in {item.rstrip("/") for item in settings.allowed_origin_list}:
        raise APIError(403, "CSRF_FAILED", "The request could not be verified.")
