"""Administrator-only approval and account management endpoints."""

from __future__ import annotations

import html
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.audit import write_audit
from app.auth.deps import csrf_guard, require_admin, require_super_admin
from app.auth.emailer import queue_email
from app.auth.ratelimit import ip_key, rate_limit
from app.auth.schemas import CreateAdminBody, RejectBody
from app.auth.tokens import create_one_time_token
from app.config import settings
from app.db import get_db
from app.models_db import User
from app.validation import APIError
from app.auth.router import normalize_email

router = APIRouter()


def _request_item(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "status": user.status,
        "created_at": user.created_at,
        "rejected_reason": user.rejected_reason,
    }


@router.get("/signup-requests")
def list_signup_requests(
    request: Request,
    status: str = Query(default="pending", pattern="^(pending|approved|rejected)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rate_limit(request, [(f"perwer:rate:admin:user:{admin.id}", 60, 60)])
    total = db.scalar(select(func.count()).select_from(User).where(User.status == status)) or 0
    users = db.scalars(
        select(User).where(User.status == status).order_by(User.created_at.desc(), User.id).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {"requests": [_request_item(user) for user in users], "page": page, "page_size": page_size, "total": total}


@router.post("/signup-requests/{user_id}/approve", dependencies=[Depends(csrf_guard)])
def approve_request(
    user_id: str,
    request: Request,
    background_tasks: BackgroundTasks,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rate_limit(request, [(f"perwer:rate:admin:user:{admin.id}", 60, 60)])
    user = db.get(User, user_id)
    if user is None or user.status != "pending":
        raise APIError(404, "REQUEST_NOT_FOUND", "Pending sign-up request was not found.")
    now = datetime.now(timezone.utc)
    user.status = "approved"
    user.approved_at = now
    user.approved_by = admin.id
    user.rejected_reason = None
    _, raw_token = create_one_time_token(db, user, "setup", request)
    write_audit(db, "signup_approved", actor_id=admin.id, target_user_id=user.id, request=request)
    db.commit()
    link = f"{settings.frontend_base_url.rstrip('/')}/set-password#token={raw_token}"
    queue_email(
        background_tasks,
        user.email,
        "Your Perwer access request was approved",
        f"Your request was approved. Set your password within {settings.setup_token_hours} hours: {link}",
        f'<p>Your request was approved. <a href="{html.escape(link, quote=True)}">Set your password</a>. This one-time link expires in {settings.setup_token_hours} hours.</p>',
    )
    return {"id": user.id, "status": user.status}


@router.post("/signup-requests/{user_id}/reject", dependencies=[Depends(csrf_guard)])
def reject_request(
    user_id: str,
    body: RejectBody,
    request: Request,
    background_tasks: BackgroundTasks,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rate_limit(request, [(f"perwer:rate:admin:user:{admin.id}", 60, 60)])
    user = db.get(User, user_id)
    if user is None or user.status != "pending":
        raise APIError(404, "REQUEST_NOT_FOUND", "Pending sign-up request was not found.")
    user.status = "rejected"
    user.rejected_reason = body.reason.strip() if body.reason and body.reason.strip() else None
    write_audit(db, "signup_rejected", actor_id=admin.id, target_user_id=user.id, request=request)
    db.commit()
    reason_text = f" Reason: {user.rejected_reason}" if user.rejected_reason else ""
    queue_email(
        background_tasks,
        user.email,
        "Update on your Perwer access request",
        f"We could not verify your request, so access was not granted.{reason_text} Contact your administrator if you have questions.",
    )
    return {"id": user.id, "status": user.status}


@router.get("/users")
def list_users(
    request: Request,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rate_limit(request, [(f"perwer:rate:admin:user:{admin.id}", 60, 60)])
    total = db.scalar(select(func.count()).select_from(User)) or 0
    users = db.scalars(
        select(User).order_by(User.created_at.desc(), User.id).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "users": [{
            "id": user.id, "email": user.email, "role": user.role, "status": user.status,
            "token_version": user.token_version, "created_at": user.created_at,
            "last_login_at": user.last_login_at,
        } for user in users],
        "page": page,
        "page_size": page_size,
        "total": total,
    }


@router.post("/admins", dependencies=[Depends(csrf_guard)])
def create_admin(
    body: CreateAdminBody,
    request: Request,
    background_tasks: BackgroundTasks,
    super_admin: User = Depends(require_super_admin),
    db: Session = Depends(get_db),
):
    rate_limit(request, [(f"perwer:rate:admin:user:{super_admin.id}", 60, 60)])
    email = normalize_email(body.email)
    if email == settings.super_admin_email.strip().casefold():
        raise APIError(409, "ADMIN_ALREADY_EXISTS", "The primary super administrator is configured separately.")
    user = db.scalar(select(User).where(User.email == email))
    if user is not None and user.role in {"admin", "super_admin"}:
        raise APIError(409, "ADMIN_ALREADY_EXISTS", "An administrator already exists for this email.")

    now = datetime.now(timezone.utc)
    if user is None:
        user = User(
            id=str(uuid4()), email=email, role="admin", status="approved", token_version=0,
            created_at=now, approved_at=now, approved_by=super_admin.id,
        )
        db.add(user)
        db.flush()
    else:
        user.role = "admin"
        user.status = "approved"
        user.password_hash = None
        user.token_version += 1
        user.approved_at = now
        user.approved_by = super_admin.id
        user.rejected_reason = None

    _, raw_token = create_one_time_token(db, user, "setup", request)
    write_audit(db, "admin_created_by_super_admin", actor_id=super_admin.id, target_user_id=user.id, request=request)
    db.commit()
    link = f"{settings.frontend_base_url.rstrip('/')}/set-password#token={raw_token}"
    queue_email(
        background_tasks,
        user.email,
        "Your Perwer administrator account",
        f"A super administrator created an administrator account for you. Set your password within {settings.setup_token_hours} hours: {link}",
        f'<p>A super administrator created an administrator account for you. <a href="{html.escape(link, quote=True)}">Set your password</a>. This one-time link expires in {settings.setup_token_hours} hours.</p>',
    )
    return {"id": user.id, "email": user.email, "role": user.role, "status": user.status}


@router.post("/users/{user_id}/disable", dependencies=[Depends(csrf_guard)])
def disable_user(user_id: str, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return _change_user(user_id, "disable", request, admin, db)


@router.post("/users/{user_id}/enable", dependencies=[Depends(csrf_guard)])
def enable_user(user_id: str, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return _change_user(user_id, "enable", request, admin, db)


@router.post("/users/{user_id}/force-logout", dependencies=[Depends(csrf_guard)])
def force_logout_user(user_id: str, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return _change_user(user_id, "force-logout", request, admin, db)


def _change_user(user_id: str, action: str, request: Request, admin: User, db: Session) -> dict:
    rate_limit(request, [(f"perwer:rate:admin:user:{admin.id}", 60, 60)])
    user = db.get(User, user_id)
    if user is None:
        raise APIError(404, "USER_NOT_FOUND", "User was not found.")
    if user.role == "super_admin":
        raise APIError(403, "FORBIDDEN", "The configured super administrator cannot be changed here.")
    if user.role == "admin" and admin.role != "super_admin":
        raise APIError(403, "FORBIDDEN", "Only the super administrator can manage administrator accounts.")
    if user.id == admin.id and action in {"disable", "force-logout"}:
        raise APIError(422, "INVALID_REQUEST", "An administrator cannot disable or revoke their own account here.")
    if action == "disable":
        if user.status == "active":
            user.status = "disabled"
            user.token_version += 1
    elif action == "enable":
        if user.status != "disabled":
            raise APIError(422, "INVALID_REQUEST", "Only disabled users can be enabled.")
        user.status = "active"
    else:
        user.token_version += 1
    write_audit(db, f"user_{action.replace('-', '_')}", actor_id=admin.id, target_user_id=user.id, request=request)
    db.commit()
    return {"id": user.id, "status": user.status, "token_version": user.token_version}
