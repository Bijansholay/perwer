"""Request parsing and validation for operational-record inputs."""

from __future__ import annotations

import json
from dataclasses import dataclass
from io import BytesIO
from typing import Any

import pandas as pd
from fastapi import Request

from app.config import settings

RECOMMENDED_HISTORY_DAYS = 14


class APIError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details: dict[str, Any] | None = None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}
        super().__init__(message)


@dataclass
class ParsedInput:
    frame: pd.DataFrame
    filename: str | None
    source: str
    site_id: str | None = None
    raw_bytes: bytes | None = None


def _too_large(size: int) -> APIError:
    return APIError(
        413,
        "FILE_TOO_LARGE",
        f"This file is larger than the {settings.max_upload_mb} MB limit.",
        {"size_bytes": size, "max_upload_mb": settings.max_upload_mb},
    )


async def parse_request(request: Request) -> ParsedInput:
    """Read a multipart file or JSON rows without interpreting uploaded content as code."""
    content_type = request.headers.get("content-type", "").lower()
    max_bytes = settings.max_upload_mb * 1024 * 1024

    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        upload = form.get("file")
        if upload is None or not hasattr(upload, "read"):
            raise APIError(422, "UNREADABLE_FILE", "Multipart request must include a file field.")
        filename = getattr(upload, "filename", None) or "upload"
        suffix = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
        if suffix not in {"csv", "xlsx"}:
            raise APIError(415, "UNSUPPORTED_FILE", "Only CSV and Excel (.xlsx) files are supported.", {"filename": filename})
        contents = await upload.read(max_bytes + 1)
        if len(contents) > max_bytes:
            raise _too_large(len(contents))
        try:
            if suffix == "csv":
                frame = pd.read_csv(BytesIO(contents))
            else:
                frame = pd.read_excel(BytesIO(contents), engine="openpyxl")
        except Exception as exc:
            raise APIError(422, "UNREADABLE_FILE", "We couldn't read this file. Check that it's a valid CSV or Excel file.", {"reason": str(exc)}) from exc
        site_id_value = form.get("site_id")
        return ParsedInput(
            frame=frame,
            filename=filename,
            source="file",
            site_id=str(site_id_value).strip() if site_id_value else None,
            raw_bytes=contents,
        )

    if content_type.startswith("application/json"):
        body = await request.body()
        if len(body) > max_bytes:
            raise _too_large(len(body))
        try:
            payload = json.loads(body)
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise APIError(422, "UNREADABLE_FILE", "Request body must be valid JSON containing a rows array.") from exc
        rows = payload.get("rows") if isinstance(payload, dict) else None
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise APIError(422, "UNREADABLE_FILE", "JSON request must have the shape {\"rows\": [{...}, ...]}.")
        site_id_value = payload.get("site_id")
        return ParsedInput(
            frame=pd.DataFrame(rows),
            filename=None,
            source="json",
            site_id=str(site_id_value).strip() if site_id_value else None,
        )

    raise APIError(415, "UNSUPPORTED_FILE", "Send multipart/form-data with a CSV/XLSX file or application/json rows.")


def validate_frame(frame: pd.DataFrame, artifact: dict[str, Any]) -> tuple[pd.DataFrame, list[str]]:
    """Validate required columns and dates; return trimmed columns and feature warnings."""
    frame = frame.copy()
    frame.columns = [str(column).strip() for column in frame.columns]
    cfg = artifact["cfg"]
    site_col, day_col = cfg["site_col"], cfg["day_col"]

    missing_required = [column for column in (site_col, day_col) if column not in frame.columns]
    if missing_required:
        raise APIError(
            422,
            "MISSING_COLUMNS",
            f"Your file is missing these columns: {', '.join(missing_required)}. Please use the template.",
            {"missing": missing_required, "missing_columns": missing_required},
        )

    try:
        import core

        frame[day_col] = core.parse_days(frame[day_col], cfg["date_format"])
    except Exception as exc:
        message = str(exc)
        if "future" in message.lower():
            raise APIError(422, "FUTURE_DATES", "Some dates in the Day column are in the future.", {"reason": message}) from exc
        raise APIError(422, "BAD_DATES", "Some dates in the Day column couldn't be read. Use the same date format as the template.", {"reason": message}) from exc

    schema = artifact["schema"]
    expected = list(dict.fromkeys([site_col, day_col, *schema.get("static_cat", []), *schema.get("static_num", []), *schema.get("dyn_cols", [])]))
    warnings = [f"Missing column: {column}" for column in expected if column not in frame.columns]

    min_days = int(cfg.get("min_history_days", 1))
    days_by_site = frame.groupby(site_col, dropna=True)[day_col].nunique()
    if not (days_by_site >= min_days).any():
        raise APIError(
            422,
            "NO_SCORABLE_SITES",
            f"No site has the {min_days} days of data needed for a score.",
            {"min_history_days": min_days},
        )

    def short_history_warning(limit: int) -> str | None:
        short_sites = days_by_site[days_by_site < limit]
        if short_sites.empty:
            return None
        count = len(short_sites)
        noun = "site" if count == 1 else "sites"
        verb = "has" if count == 1 else "have"
        names = ", ".join(str(site) for site in short_sites.index[:5])
        scores = "its score" if count == 1 else "their scores"
        reliability = "isn't reliable" if count == 1 else "aren't reliable"
        if limit != min_days:
            reliability = "may be less reliable"
        return f"{count} {noun} {verb} less than {limit} days of data, so {scores} {reliability}: {names}"

    minimum_warning = short_history_warning(min_days)
    recommended_warning = short_history_warning(RECOMMENDED_HISTORY_DAYS)
    if minimum_warning:
        warnings.append(minimum_warning)
    if recommended_warning:
        warnings.append(recommended_warning)

    return frame, warnings
