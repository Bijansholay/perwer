"""Optional shared API-key authentication."""

import hmac

from fastapi import Header, Request

from app.config import settings
from app.validation import APIError


def require_api_key(
    request: Request,
    supplied_key: str | None = Header(default=None, alias="X-API-Key"),
) -> None:
    expected = settings.api_key
    if expected and (supplied_key is None or not hmac.compare_digest(supplied_key, expected)):
        raise APIError(401, "UNAUTHORIZED", "A valid X-API-Key header is required.")
