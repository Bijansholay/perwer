"""Redis-backed sliding-window limits for auth and authenticated API traffic."""

from __future__ import annotations

import logging
import time
from functools import lru_cache
from uuid import uuid4

from fastapi import Depends, Request
from redis import Redis
from redis.exceptions import RedisError

from app.auth.audit import client_ip
from app.auth.deps import get_current_user
from app.config import settings
from app.models_db import User
from app.validation import APIError

logger = logging.getLogger(__name__)

_WINDOW_SCRIPT = """
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local cap = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= cap then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry = window
  if oldest[2] then retry = math.max(1, tonumber(oldest[2]) + window - now) end
  return {0, retry}
end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window + 1000)
return {1, 0}
"""


def _redis_error_reason(exc: RedisError) -> str:
    """Classify Redis errors for logs without exposing messages or rate-limit keys."""
    error_type = type(exc).__name__.casefold()
    message = str(exc).casefold()
    if "auth" in error_type or any(value in message for value in ("noauth", "wrongpass", "invalid username-password")):
        return "credentials_rejected"
    if any(value in message for value in ("noperm", "no permission", "permission denied", "read-only", "read only", "readonly")):
        return "write_permission_denied"
    if "unknown command" in message:
        return "unsupported_command"
    if any(value in message for value in ("quota", "max requests", "request limit", "rate limit exceeded")):
        return "provider_quota_exceeded"
    if any(value in message for value in ("eval", "lua", "script")):
        return "script_command_rejected"
    if error_type == "responseerror":
        return "server_rejected_command"
    return "connection_or_protocol_error"


@lru_cache
def redis_client() -> Redis:
    return Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=1, socket_timeout=1)


def sliding_window(key: str, limit: int, seconds: int, *, fail_closed: bool = True) -> tuple[bool, int]:
    now_ms = int(time.time() * 1000)
    try:
        allowed, retry_ms = redis_client().eval(
            _WINDOW_SCRIPT, 1, key, now_ms, seconds * 1000, limit, str(uuid4())
        )
        return bool(int(allowed)), max(1, (int(retry_ms) + 999) // 1000)
    except RedisError as exc:
        logger.error(
            "Redis rate limiter unavailable fail_closed=%s error=%s reason=%s",
            fail_closed,
            type(exc).__name__,
            _redis_error_reason(exc),
        )
        if fail_closed:
            raise APIError(503, "RATE_LIMIT_UNAVAILABLE", "Authentication is temporarily unavailable.") from exc
        return True, 0


def rate_limit(request: Request, limits: list[tuple[str, int, int]], *, fail_closed: bool = True) -> None:
    for key, limit, seconds in limits:
        allowed, retry_after = sliding_window(key, limit, seconds, fail_closed=fail_closed)
        if not allowed:
            raise APIError(
                429, "RATE_LIMITED", "Too many attempts. Try again later.",
                {"retry_after_seconds": retry_after},
            )


def email_key(email: str, scope: str) -> str:
    return f"perwer:rate:{scope}:email:{email}"


def ip_key(request: Request, scope: str) -> str:
    return f"perwer:rate:{scope}:ip:{client_ip(request) or 'unknown'}"


def auth_rate_limit(request: Request, scope: str, limits: list[tuple[str, int, int]], *, silent=False) -> bool:
    """Check auth limits; silent mode is for duplicate signup requests per email."""
    for key, limit, seconds in limits:
        allowed, retry_after = sliding_window(key, limit, seconds, fail_closed=True)
        if not allowed:
            if silent:
                return False
            raise APIError(
                429, "RATE_LIMITED", "Too many attempts. Try again later.",
                {"retry_after_seconds": retry_after},
            )
    return True


def record_failed_login(email: str) -> tuple[int, bool]:
    try:
        client = redis_client()
        key = email_key(email, "login-failures")
        count = int(client.incr(key))
        if count == 1:
            client.expire(key, 3600)
        return count, count == 20
    except RedisError as exc:
        logger.error("Redis login-failure counter unavailable error=%s", type(exc).__name__)
        raise APIError(503, "RATE_LIMIT_UNAVAILABLE", "Authentication is temporarily unavailable.") from exc


def clear_failed_logins(email: str) -> None:
    try:
        redis_client().delete(email_key(email, "login-failures"))
    except RedisError as exc:
        logger.error("Redis login counter reset failed error=%s", type(exc).__name__)
        raise APIError(503, "RATE_LIMIT_UNAVAILABLE", "Authentication is temporarily unavailable.") from exc


def record_token_failure(token_hash: str, purpose: str) -> int:
    try:
        client = redis_client()
        key = f"perwer:token-attempts:{purpose}:{token_hash}"
        count = int(client.incr(key))
        if count == 1:
            client.expire(key, 172800)
        return count
    except RedisError as exc:
        logger.error("Redis one-time token counter unavailable error=%s", type(exc).__name__)
        raise APIError(503, "RATE_LIMIT_UNAVAILABLE", "Authentication is temporarily unavailable.") from exc


def enforce_authenticated_limit(request: Request, user: User = Depends(get_current_user)) -> None:
    path = request.url.path
    if path.startswith("/api/v1/score") and request.method == "POST":
        limits = [(f"perwer:rate:score:user:{user.id}", 20, 60)]
    else:
        limits = [(f"perwer:rate:api:user:{user.id}", 120, 60)]
    rate_limit(request, limits, fail_closed=False)
