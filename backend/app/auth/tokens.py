"""Hashed one-time setup and password-reset tokens."""

from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth.audit import write_audit
from app.config import settings
from app.models_db import OneTimeToken, User


def token_digest(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_one_time_token(db: Session, user: User, purpose: str, request=None) -> tuple[OneTimeToken, str]:
    now = datetime.now(timezone.utc)
    db.execute(delete(OneTimeToken).where(OneTimeToken.user_id == user.id, OneTimeToken.purpose == purpose))
    raw_token = secrets.token_urlsafe(32)
    hours = settings.setup_token_hours if purpose == "setup" else settings.reset_token_hours
    record = OneTimeToken(
        id=secrets.token_hex(16), user_id=user.id, purpose=purpose,
        token_hash=token_digest(raw_token), expires_at=now + timedelta(hours=hours),
        created_at=now, attempts=0,
    )
    db.add(record)
    db.flush()
    write_audit(db, f"{purpose}_token_created", target_user_id=user.id, request=request)
    return record, raw_token


def find_valid_token(db: Session, raw_token: str, purpose: str) -> tuple[OneTimeToken, User] | None:
    digest = token_digest(raw_token)
    row = db.execute(
        select(OneTimeToken, User)
        .join(User, User.id == OneTimeToken.user_id)
        .where(OneTimeToken.token_hash == digest, OneTimeToken.purpose == purpose)
    ).first()
    if row is None:
        return None
    token, user = row
    now = datetime.now(timezone.utc)
    expires = token.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if token.used_at is not None or expires <= now or token.attempts >= 5:
        return None
    return token, user
