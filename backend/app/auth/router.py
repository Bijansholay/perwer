"""Public authentication endpoints for approval-based accounts."""

from __future__ import annotations

import html
import re
import time
import unicodedata
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.audit import client_ip, write_audit
from app.auth.deps import csrf_guard, get_current_user
from app.auth.emailer import queue_email
from app.auth.passwords import hash_password, password_hash_needs_upgrade, password_problem, verify_password
from app.auth.ratelimit import (
    auth_rate_limit,
    clear_failed_logins,
    email_key,
    ip_key,
    rate_limit,
    record_failed_login,
    record_token_failure,
)
from app.auth.schemas import ChangePasswordBody, EmailBody, LoginBody, TokenPasswordBody
from app.auth.session import clear_session, issue_session, session_cookie_name
from app.auth.tokens import create_one_time_token, find_valid_token, token_digest
from app.config import settings
from app.db import get_db
from app.models_db import OneTimeToken, User
from app.validation import APIError

router = APIRouter()
GENERIC_SIGNUP_MESSAGE = "Thanks. If your request can be considered, you will get an email once an admin has reviewed it."
GENERIC_FORGOT_MESSAGE = "If an account can receive a recovery link, instructions will be sent shortly."
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def normalize_email(value: str) -> str:
    email = unicodedata.normalize("NFKC", value).strip().casefold()
    if len(email) > 320 or not EMAIL_RE.fullmatch(email):
        raise APIError(422, "VALIDATION_ERROR", "Enter a valid email address.")
    return email


def _user_payload(user: User) -> dict:
    return {"id": user.id, "email": user.email, "role": user.role}


def _valid_link(path: str, raw_token: str) -> str:
    return f"{settings.frontend_base_url.rstrip('/')}/{path}#token={raw_token}"


def _record_token_attempt(db: Session, raw: str, purpose: str, request: Request) -> None:
    digest = token_digest(raw)
    attempts = record_token_failure(digest, purpose)
    token = db.scalar(select(OneTimeToken).where(OneTimeToken.token_hash == digest, OneTimeToken.purpose == purpose))
    if token is not None and token.used_at is None:
        token.attempts = max(token.attempts + 1, attempts)
        if attempts >= 5:
            token.used_at = datetime.now(timezone.utc)
        write_audit(db, f"{purpose}_token_attempt_failed", target_user_id=token.user_id, request=request)
        db.commit()


def _queue_password_notice(background_tasks: BackgroundTasks, user: User) -> None:
    queue_email(
        background_tasks,
        user.email,
        "Your Perwer password was changed",
        "Your Perwer account password was changed. If you did not make this change, contact your administrator.",
    )


def _pad_generic_response(started_at: float) -> None:
    # Signup and recovery must not reveal account existence through obvious timing gaps.
    remaining = 0.1 - (time.perf_counter() - started_at)
    if remaining > 0:
        time.sleep(remaining)


@router.post("/auth/signup-request", status_code=202, dependencies=[Depends(csrf_guard)])
def signup_request(
    body: EmailBody,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    started_at = time.perf_counter()
    email = normalize_email(body.email)
    rate_limit(request, [(ip_key(request, "signup"), 3, 3600)], fail_closed=True)
    if not auth_rate_limit(request, "signup-email", [(email_key(email, "signup"), 1, 86400)], silent=True):
        _pad_generic_response(started_at)
        return {"message": GENERIC_SIGNUP_MESSAGE}

    user = db.scalar(select(User).where(User.email == email))
    created = False
    if user is None:
        user = User(
            id=str(uuid4()), email=email, role="user", status="pending", token_version=0,
            created_at=datetime.now(timezone.utc),
        )
        db.add(user)
        try:
            db.flush()
            write_audit(db, "signup_requested", target_user_id=user.id, request=request)
            db.commit()
            created = True
        except IntegrityError:
            db.rollback()
    else:
        write_audit(db, "signup_requested", target_user_id=user.id, request=request)
        db.commit()
    if created:
        admins = db.scalars(
            select(User).where(User.role.in_(("admin", "super_admin")), User.status == "active")
        ).all()
        review_url = settings.frontend_base_url.rstrip("/")
        safe_email = html.escape(email)
        for admin in admins:
            queue_email(
                background_tasks,
                admin.email,
                "New Perwer sign-up request",
                f"A new sign-up request was submitted by {email}. Review it in the admin dashboard: {review_url}",
                f'<p>A new sign-up request was submitted by <strong>{safe_email}</strong>.</p>'
                f'<p><a href="{html.escape(review_url, quote=True)}">Open Perwer to review the request</a></p>',
            )
    _pad_generic_response(started_at)
    return {"message": GENERIC_SIGNUP_MESSAGE}


@router.post("/auth/login", dependencies=[Depends(csrf_guard)])
def login(
    body: LoginBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    email = normalize_email(body.email)
    address = client_ip(request) or "unknown"
    rate_limit(request, [
        (f"perwer:rate:login:email-ip:{email}:{address}", 5, 900),
        (ip_key(request, "login"), 30, 900),
    ])
    user = db.scalar(select(User).where(User.email == email))
    active_hash = user.password_hash if user and user.status == "active" else None
    valid = verify_password(active_hash, body.password)
    if not valid:
        count, threshold = record_failed_login(email)
        write_audit(db, "login_failed", target_user_id=user.id if user else None, request=request)
        db.commit()
        if count >= 20:
            time.sleep(2)
        if threshold and user is not None and user.status == "active":
            queue_email(
                background_tasks, user.email, "Unusual sign-in activity",
                "We detected repeated unsuccessful sign-in attempts for your Perwer account. If this was not you, contact your administrator.",
            )
        raise APIError(401, "INVALID_CREDENTIALS", "Invalid email or password.")

    clear_failed_logins(email)
    if password_hash_needs_upgrade(user.password_hash):
        user.password_hash = hash_password(body.password)
    user.last_login_at = datetime.now(timezone.utc)
    write_audit(db, "login_ok", actor_id=user.id, target_user_id=user.id, request=request)
    db.commit()
    expires_at = issue_session(user, response)
    return {"user": _user_payload(user), "expires_at": expires_at}


@router.post("/auth/logout", status_code=204, dependencies=[Depends(csrf_guard), Depends(get_current_user)])
def logout(request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rate_limit(request, [(f"perwer:rate:api:user:{user.id}", 120, 60)])
    write_audit(db, "logout", actor_id=user.id, target_user_id=user.id, request=request)
    db.commit()
    clear_session(response)
    response.status_code = 204
    return response


@router.get("/auth/me")
def me(request: Request, user: User = Depends(get_current_user)):
    rate_limit(request, [(f"perwer:rate:api:user:{user.id}", 120, 60)])
    token = request.cookies.get(session_cookie_name())
    from app.auth.session import decode_session
    claims = decode_session(token)
    expires_at = datetime.fromtimestamp(int(claims["exp"]), tz=timezone.utc).isoformat().replace("+00:00", "Z")
    return {"user": _user_payload(user), "expires_at": expires_at}


@router.post("/auth/set-password", status_code=204, dependencies=[Depends(csrf_guard)])
def set_password(body: TokenPasswordBody, request: Request, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    rate_limit(request, [(ip_key(request, "set-password"), 10, 3600)])
    match = find_valid_token(db, body.token, "setup")
    if match is None:
        _record_token_attempt(db, body.token, "setup", request)
        raise APIError(400, "TOKEN_INVALID", "This link is invalid or has expired.")
    token, user = match
    if user.status != "approved":
        _record_token_attempt(db, body.token, "setup", request)
        raise APIError(400, "TOKEN_INVALID", "This link is invalid or has expired.")
    problem = password_problem(body.password)
    if problem:
        _record_token_attempt(db, body.token, "setup", request)
        raise APIError(422, "WEAK_PASSWORD", problem, {"reason": problem})
    now = datetime.now(timezone.utc)
    user.password_hash = hash_password(body.password)
    user.password_changed_at = now
    user.status = "active"
    token.used_at = now
    write_audit(db, "password_set", target_user_id=user.id, request=request)
    db.commit()
    _queue_password_notice(background_tasks, user)
    return Response(status_code=204)


@router.post("/auth/forgot-password", status_code=202, dependencies=[Depends(csrf_guard)])
def forgot_password(body: EmailBody, request: Request, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    started_at = time.perf_counter()
    email = normalize_email(body.email)
    rate_limit(request, [
        (ip_key(request, "forgot-password"), 10, 3600),
        (email_key(email, "forgot-password"), 3, 3600),
    ])
    user = db.scalar(select(User).where(User.email == email))
    if user is not None and user.status in {"active", "approved"}:
        purpose = "reset" if user.status == "active" else "setup"
        _, raw = create_one_time_token(db, user, purpose, request)
        db.commit()
        path = "reset-password" if purpose == "reset" else "set-password"
        link = _valid_link(path, raw)
        queue_email(
            background_tasks,
            user.email,
            "Reset your Perwer password" if purpose == "reset" else "Set your Perwer password",
            f"Use this one-time link within {settings.reset_token_hours if purpose == 'reset' else settings.setup_token_hours} hours: {link}",
            f'<p>Use this one-time link: <a href="{html.escape(link, quote=True)}">Continue</a></p>',
        )
    _pad_generic_response(started_at)
    return {"message": GENERIC_FORGOT_MESSAGE}


@router.post("/auth/reset-password", status_code=204, dependencies=[Depends(csrf_guard)])
def reset_password(body: TokenPasswordBody, request: Request, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    rate_limit(request, [(ip_key(request, "reset-password"), 10, 3600)])
    match = find_valid_token(db, body.token, "reset")
    if match is None:
        _record_token_attempt(db, body.token, "reset", request)
        raise APIError(400, "TOKEN_INVALID", "This link is invalid or has expired.")
    token, user = match
    if user.status != "active":
        _record_token_attempt(db, body.token, "reset", request)
        raise APIError(400, "TOKEN_INVALID", "This link is invalid or has expired.")
    problem = password_problem(body.password)
    if problem:
        _record_token_attempt(db, body.token, "reset", request)
        raise APIError(422, "WEAK_PASSWORD", problem, {"reason": problem})
    now = datetime.now(timezone.utc)
    user.password_hash = hash_password(body.password)
    user.password_changed_at = now
    user.token_version += 1
    token.used_at = now
    write_audit(db, "password_reset", target_user_id=user.id, request=request)
    db.commit()
    _queue_password_notice(background_tasks, user)
    return Response(status_code=204)


@router.post("/auth/change-password", dependencies=[Depends(csrf_guard)])
def change_password(
    body: ChangePasswordBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rate_limit(request, [(f"perwer:rate:change-password:user:{user.id}", 5, 3600)])
    if not verify_password(user.password_hash, body.current_password):
        write_audit(db, "password_change_failed", actor_id=user.id, target_user_id=user.id, request=request)
        db.commit()
        raise APIError(401, "INVALID_CREDENTIALS", "Current password is incorrect.")
    problem = password_problem(body.new_password)
    if problem:
        raise APIError(422, "WEAK_PASSWORD", problem, {"reason": problem})
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = datetime.now(timezone.utc)
    user.token_version += 1
    write_audit(db, "password_changed", actor_id=user.id, target_user_id=user.id, request=request)
    db.commit()
    expires_at = issue_session(user, response)
    _queue_password_notice(background_tasks, user)
    return {"user": _user_payload(user), "expires_at": expires_at}
