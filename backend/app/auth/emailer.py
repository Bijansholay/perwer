"""Send approval and account emails through Resend or the development console."""

from __future__ import annotations

import json
import hashlib
import logging
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.config import settings

logger = logging.getLogger(__name__)


def _resend_error_code(exc: HTTPError) -> str:
    """Return an allowlisted error category without logging provider response text."""
    try:
        raw_body = exc.read()
    except OSError:
        return "unavailable"
    if not raw_body:
        return "empty_response"
    try:
        payload = json.loads(raw_body)
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return "unstructured_response"
    if not isinstance(payload, dict):
        return "unstructured_response"
    nested = payload.get("error")
    candidates = [payload.get("name"), payload.get("code")]
    messages = [payload.get("message")]
    if isinstance(nested, dict):
        candidates.extend([nested.get("name"), nested.get("code"), nested.get("type")])
        messages.append(nested.get("message"))
    for candidate in candidates:
        if isinstance(candidate, str) and re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", candidate):
            # Keep only short machine identifiers; these are safe for logs.
            return candidate

    message = " ".join(value for value in messages if isinstance(value, str)).casefold()
    if any(term in message for term in ("testing emails", "only send", "test mode")):
        return "testing_recipient_restriction"
    if "domain" in message and any(term in message for term in ("verify", "verified", "verification")):
        return "sender_domain_not_verified"
    if "api key" in message and any(term in message for term in ("invalid", "permission", "access", "restricted")):
        return "api_key_rejected"
    if exc.code == 403:
        return "forbidden_unclassified"
    return "provider_rejected"


def _safe_response_header(exc: HTTPError, name: str) -> str:
    """Return a short, log-safe response header value or a neutral fallback."""
    value = exc.headers.get(name, "") if exc.headers else ""
    if not isinstance(value, str):
        return "unknown"
    value = value.strip().lower()
    if name.lower() == "content-type":
        value = value.split(";", 1)[0].strip()
    return value[:80] if re.fullmatch(r"[a-z0-9._+/-]+", value) else "unknown"


def send_email(to: str, subject: str, text: str, html: str | None = None) -> None:
    # Cap mail to each recipient even when multiple endpoints can trigger messages.
    from redis.exceptions import RedisError
    from app.auth.ratelimit import redis_client

    recipient_key = hashlib.sha256(to.strip().casefold().encode("utf-8")).hexdigest()
    try:
        client = redis_client()
        count = int(client.incr(f"perwer:email-daily:{recipient_key}"))
        if count == 1:
            client.expire(f"perwer:email-daily:{recipient_key}", 86400)
        if count > 10:
            logger.warning("email suppressed reason=daily_recipient_cap")
            return
    except RedisError as exc:
        logger.error("email suppressed reason=rate_limit_unavailable error=%s", type(exc).__name__)
        return

    provider = settings.email_provider.lower()
    if provider == "console":
        safe_text = re.sub(r"https?://[^\s]+#token=[^\s]+", "[one-time link redacted]", text)
        logger.info("development email queued subject=%s body=%s", subject, safe_text)
        return
    if provider != "resend":
        raise RuntimeError("EMAIL_PROVIDER must be 'resend' or 'console'.")
    if not settings.resend_api_key:
        raise RuntimeError("RESEND_API_KEY is required to send email through Resend.")

    payload = {"from": settings.mail_from, "to": [to], "subject": subject, "text": text}
    if settings.mail_reply_to.strip():
        payload["reply_to"] = settings.mail_reply_to.strip()
    if html:
        payload["html"] = html
    request = Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings.resend_api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            # Identify our service instead of urllib's generic Python-urllib user agent.
            "User-Agent": "Perwer-API/1.0",
        },
        method="POST",
    )
    for attempt in range(3):
        try:
            with urlopen(request, timeout=8) as response:
                if response.status >= 300:
                    raise RuntimeError(f"Resend returned status {response.status}.")
            logger.info("email delivered provider=resend subject=%s", subject)
            return
        except HTTPError as exc:
            # Provider and intermediary bodies can contain sensitive details; log safe metadata only.
            provider_code = _resend_error_code(exc)
            content_type = _safe_response_header(exc, "content-type")
            response_server = _safe_response_header(exc, "server")
            cf_ray = _safe_response_header(exc, "cf-ray")
            cf_mitigated = _safe_response_header(exc, "cf-mitigated")
            if exc.code == 403 and response_server == "cloudflare" and provider_code == "unstructured_response":
                provider_code = "cloudflare_edge_block"
            if 400 <= exc.code < 500 and exc.code != 429:
                logger.error(
                    "email delivery rejected provider=resend subject=%s http_status=%d provider_code=%s content_type=%s response_server=%s cf_mitigated=%s cf_ray=%s",
                    subject,
                    exc.code,
                    provider_code,
                    content_type,
                    response_server,
                    cf_mitigated,
                    cf_ray,
                )
                return
            if attempt == 2:
                logger.error(
                    "email delivery failed provider=resend subject=%s http_status=%d provider_code=%s content_type=%s response_server=%s cf_mitigated=%s cf_ray=%s",
                    subject,
                    exc.code,
                    provider_code,
                    content_type,
                    response_server,
                    cf_mitigated,
                    cf_ray,
                )
                return
            time.sleep(0.5 * (2 ** attempt))
        except (URLError, TimeoutError, RuntimeError) as exc:
            if attempt == 2:
                logger.error("email delivery failed provider=resend subject=%s error=%s", subject, type(exc).__name__)
                return
            time.sleep(0.5 * (2 ** attempt))


def queue_email(background_tasks, to: str, subject: str, text: str, html: str | None = None) -> None:
    background_tasks.add_task(send_email, to, subject, text, html)
