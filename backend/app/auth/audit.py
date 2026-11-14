"""Write security-relevant account events without secrets."""

from __future__ import annotations

import ipaddress
from datetime import datetime, timezone
from uuid import uuid4

from app.config import settings
from app.models_db import AuditLog


def client_ip(request) -> str | None:
    if request is None or request.client is None:
        return None
    peer = request.client.host
    trusted = False
    try:
        peer_address = ipaddress.ip_address(peer)
        for value in settings.trusted_proxy_ip_list:
            try:
                trusted = (
                    peer_address in ipaddress.ip_network(value, strict=False)
                    if "/" in value else peer_address == ipaddress.ip_address(value)
                )
                if trusted:
                    break
            except ValueError:
                continue
    except ValueError:
        pass
    if trusted:
        forwarded = request.headers.get("x-forwarded-for", "").split(",", 1)[0].strip()
        if forwarded:
            return forwarded[:64]
    return peer[:64]


def write_audit(db, action: str, *, actor_id=None, target_user_id=None, request=None, meta=None) -> None:
    user_agent = request.headers.get("user-agent") if request is not None else None
    db.add(AuditLog(
        id=str(uuid4()), ts=datetime.now(timezone.utc), actor_id=actor_id,
        action=action, target_user_id=target_user_id, ip=client_ip(request),
        user_agent=user_agent[:512] if user_agent else None, meta=meta or {},
    ))
