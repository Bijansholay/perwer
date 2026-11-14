from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import pandas as pd
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.config import settings
from app.db import get_db
from app.engine import load_artifact, score_df
from app.explanations import build_site_explanation
from app.models_db import Run, SiteResult, User
from app.schemas import ScoreResponse, SiteExplanation
from app.serializers import to_jsonable
from app.validation import APIError, ParsedInput, parse_request, validate_frame

logger = logging.getLogger(__name__)
router = APIRouter()


def _watchlist_row(row: pd.Series) -> dict:
    driver_text = str(row["Top drivers"] or "")
    drivers = [driver.strip() for driver in driver_text.split("; ") if driver.strip() and driver.strip() != "-"]
    return {
        "site": str(row["Site"]),
        "as_of": row["As of"],
        "risk_level": row["Risk level"],
        "risk_score_pct": row["Risk score (%)"],
        "percentile": row["Percentile vs history"],
        "unusual": row["Unusual behaviour"],
        "main_area": row["Main area"],
        "top_drivers": drivers,
    }


@router.post("/score", response_model=ScoreResponse)
def score(
    request: Request,
    input_data: ParsedInput = Depends(parse_request),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Score a daily-record upload. This sync endpoint runs in FastAPI's threadpool."""
    artifact = load_artifact()
    frame, warnings = validate_frame(input_data.frame, artifact)
    site_col, day_col = artifact["cfg"]["site_col"], artifact["cfg"]["day_col"]

    started = time.perf_counter()
    result = score_df(frame)
    latency_ms = round((time.perf_counter() - started) * 1000)
    table = result["table"]
    sites = [_watchlist_row(row) for _, row in table.iterrows()]
    levels = [row["risk_level"] for row in sites]
    unusual_count = sum(row["unusual"] in {"Unusual", "Very unusual"} for row in sites)
    run_id = str(uuid4())
    created_datetime = datetime.now(timezone.utc).replace(microsecond=0)
    created_at = created_datetime.isoformat().replace("+00:00", "Z")
    site_dates = [pd.Timestamp(site["as_of"]).date() for site in sites]
    as_of_min = min(site_dates)
    as_of_max = max(site_dates)

    response = {
        "run_id": run_id,
        "created_at": created_at,
        "model": {
            "demo": bool(artifact.get("demo", False)),
            "selected_model": artifact.get("card", {}).get("selected_model"),
            "trained_at": artifact.get("card", {}).get("trained_at"),
        },
        "horizon_days": artifact["cfg"]["n_ahead"],
        "summary": {
            "rows": len(frame),
            "sites": int(frame[site_col].nunique(dropna=True)),
            "high": levels.count("High"),
            "elevated": levels.count("Elevated"),
            "normal": levels.count("Normal"),
            "unusual": unusual_count,
            "as_of_min": as_of_min,
            "as_of_max": as_of_max,
        },
        "warnings": warnings,
        "sites": sites,
        "latency_ms": latency_ms,
    }

    run_record = Run(
        id=run_id,
        owner_id=user.id,
        created_at=created_datetime,
        filename=(input_data.filename[:255] if input_data.filename else None),
        source=input_data.source,
        n_rows=len(frame),
        n_sites=int(frame[site_col].nunique(dropna=True)),
        high_count=levels.count("High"),
        elevated_count=levels.count("Elevated"),
        normal_count=levels.count("Normal"),
        unusual_count=unusual_count,
        as_of_min=as_of_min,
        as_of_max=as_of_max,
        horizon_days=artifact["cfg"]["n_ahead"],
        model_demo=bool(artifact.get("demo", False)),
        model_trained_at=artifact.get("card", {}).get("trained_at"),
        latency_ms=latency_ms,
        warnings=warnings,
    )
    site_records = []
    for (_, table_row), public_site in zip(table.iterrows(), sites):
        explanation = build_site_explanation(result, table_row.to_dict())
        site_records.append(
            SiteResult(
                id=str(uuid4()),
                run_id=run_id,
                site_id=public_site["site"],
                as_of=pd.Timestamp(public_site["as_of"]).date(),
                risk_level=public_site["risk_level"],
                risk_score_pct=public_site["risk_score_pct"],
                percentile=public_site["percentile"],
                unusual=public_site["unusual"],
                main_area=public_site["main_area"],
                top_drivers=public_site["top_drivers"],
                explanation=explanation,
            )
        )
    run_record.site_results.extend(site_records)
    try:
        db.add(run_record)
        db.commit()
    except Exception:
        db.rollback()
        raise

    if settings.store_uploads and input_data.source == "file" and input_data.raw_bytes is not None:
        filename = Path(input_data.filename or "upload").name
        upload_path = Path("storage") / "uploads" / run_id / filename
        upload_path.parent.mkdir(parents=True, exist_ok=True)
        upload_path.write_bytes(input_data.raw_bytes)

    logger.info(
        "score completed request_id=%s run_id=%s rows=%d sites=%d latency_ms=%d",
        getattr(request.state, "request_id", "-"),
        run_id,
        len(frame),
        len(sites),
        latency_ms,
    )
    return to_jsonable(response)


@router.post("/score/explain", response_model=SiteExplanation)
def explain(
    request: Request,
    input_data: ParsedInput = Depends(parse_request),
    site_id: str | None = Query(default=None),
):
    """Score the supplied records and return one site's explanation without saving a run."""
    requested_site = (site_id or input_data.site_id or "").strip()
    if not requested_site:
        raise APIError(422, "MISSING_SITE_ID", "Provide site_id as a query parameter or request field.")

    artifact = load_artifact()
    frame, warnings = validate_frame(input_data.frame, artifact)
    started = time.perf_counter()
    result = score_df(frame)
    latency_ms = round((time.perf_counter() - started) * 1000)
    matching = result["table"][result["table"]["Site"].astype(str) == requested_site]
    if matching.empty:
        raise APIError(404, "SITE_NOT_FOUND", f"Site '{requested_site}' was not found in the scored input.", {"site_id": requested_site})
    logger.info(
        "stateless explanation request_id=%s rows=%d sites=%d latency_ms=%d",
        getattr(request.state, "request_id", "-"),
        len(frame),
        len(result["table"]),
        latency_ms,
    )
    explanation = build_site_explanation(result, matching.iloc[0].to_dict())
    explanation["warnings"] = warnings
    return explanation
