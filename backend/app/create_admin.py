"""Seed the first administrator from a trusted terminal."""

from __future__ import annotations

import argparse
import getpass
import re
import unicodedata
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select

from app.auth.audit import write_audit
from app.auth.passwords import hash_password, password_problem
from app.config import settings
from app.db import SessionLocal
from app.models_db import User


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or rotate the configured Perwer super administrator.")
    parser.add_argument("--email", help="Must match SUPER_ADMIN_EMAIL when supplied")
    args = parser.parse_args()
    email = unicodedata.normalize("NFKC", settings.super_admin_email).strip().casefold()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        parser.error("Set SUPER_ADMIN_EMAIL to a valid email address before running this command")
    if args.email and unicodedata.normalize("NFKC", args.email).strip().casefold() != email:
        parser.error("--email must match SUPER_ADMIN_EMAIL")
    password = settings.super_admin_password
    if not password:
        password = getpass.getpass("Super admin password (min 12 characters): ")
    problem = password_problem(password)
    if problem:
        parser.error(problem)
    with SessionLocal.begin() as db:
        user = db.scalar(select(User).where(User.email == email))
        now = datetime.now(timezone.utc)
        if user is None:
            user = User(
                id=str(uuid4()), email=email, password_hash=hash_password(password), role="super_admin",
                status="active", token_version=0, created_at=now, approved_at=now,
                password_changed_at=now,
            )
            db.add(user)
            db.flush()
            write_audit(db, "super_admin_seeded", actor_id=user.id, target_user_id=user.id, meta={"source": "cli"})
        else:
            user.password_hash = hash_password(password)
            user.role = "super_admin"
            user.status = "active"
            user.token_version += 1
            user.password_changed_at = now
            write_audit(db, "super_admin_seeded", actor_id=user.id, target_user_id=user.id, meta={"source": "cli", "existing": True})
        other_super_admins = db.scalars(
            select(User).where(User.role == "super_admin", User.email != email)
        ).all()
        for previous in other_super_admins:
            previous.role = "admin"
            previous.token_version += 1
            write_audit(
                db, "super_admin_reassigned", actor_id=user.id, target_user_id=previous.id,
                meta={"source": "cli"},
            )
    print(f"Super administrator ready: {email}")


if __name__ == "__main__":
    main()
