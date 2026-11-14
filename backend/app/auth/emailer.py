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
    if html:
        payload["html"] = html
    request = Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": f"Bearer {settings.resend_api_key}", "Content-Type": "application/json"},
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
            # Resend's response body can contain recipient details. Log only its HTTP status.
            if 400 <= exc.code < 500 and exc.code != 429:
                logger.error(
                    "email delivery rejected provider=resend subject=%s http_status=%d",
                    subject,
                    exc.code,
                )
                return
            if attempt == 2:
                logger.error(
                    "email delivery failed provider=resend subject=%s http_status=%d",
                    subject,
                    exc.code,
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
