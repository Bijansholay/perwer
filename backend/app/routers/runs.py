from __future__ import annotations

from datetime import timezone

from pathlib import Path

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.db import get_db
from app.config import settings
from app.models_db import Run, SiteResult, User
from app.serializers import to_jsonable
from app.validation import APIError

router = APIRouter()

_LEVEL_ORDER = {"High": 0, "Elevated": 1, "Normal": 2}


def _created_at_iso(value):
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat(timespec="seconds").replace("+00:00", "Z")


def _site_summary(row: SiteResult) -> dict:
    return {
        "site": row.site_id,
        "as_of": row.as_of,
        "risk_level": row.risk_level,
        "risk_score_pct": row.risk_score_pct,
        "percentile": row.percentile,
        "unusual": row.unusual,
        "main_area": row.main_area,
        "top_drivers": row.top_drivers,
    }


def _run_summary(run: Run) -> dict:
    return {
        "run_id": run.id,
        "created_at": _created_at_iso(run.created_at),
        "filename": run.filename,
        "source": run.source,
        "rows": run.n_rows,
        "sites": run.n_sites,
        "high": run.high_count,
        "elevated": run.elevated_count,
        "normal": run.normal_count,
        "unusual": run.unusual_count,
        "as_of_min": run.as_of_min,
        "as_of_max": run.as_of_max,
        "horizon_days": run.horizon_days,
        "demo": run.model_demo,
        "trained_at": run.model_trained_at,
        "latency_ms": run.latency_ms,
        "warnings": run.warnings,
    }


@router.get("/runs")
def list_runs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    scope = [] if user.role in {"admin", "super_admin"} else [Run.owner_id == user.id]
    total = db.scalar(select(func.count()).select_from(Run).where(*scope)) or 0
    rows = db.scalars(
        select(Run).where(*scope).order_by(Run.created_at.desc(), Run.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return to_jsonable({"runs": [_run_summary(run) for run in rows], "page": page, "page_size": page_size, "total": total})


@router.get("/runs/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    run = db.get(Run, run_id)
    if run is None:
        raise APIError(404, "RUN_NOT_FOUND", f"Run '{run_id}' was not found.", {"run_id": run_id})
    if user.role not in {"admin", "super_admin"} and run.owner_id != user.id:
        raise APIError(403, "FORBIDDEN", "You do not have access to this run.")
    site_rows = list(run.site_results)
    site_rows.sort(key=lambda row: (_LEVEL_ORDER.get(row.risk_level, 9), -row.risk_score_pct))
    return to_jsonable(
        {
            "run_id": run.id,
            "created_at": _created_at_iso(run.created_at),
            "model": {"demo": run.model_demo, "trained_at": run.model_trained_at},
            "horizon_days": run.horizon_days,
            "summary": {
                "rows": run.n_rows,
                "sites": run.n_sites,
                "high": run.high_count,
                "elevated": run.elevated_count,
                "normal": run.normal_count,
                "unusual": run.unusual_count,
                "as_of_min": run.as_of_min,
                "as_of_max": run.as_of_max,
            },
            "filename": run.filename,
            "source": run.source,
            "warnings": run.warnings,
            "latency_ms": run.latency_ms,
            "sites": [_site_summary(row) for row in site_rows],
        }
    )


@router.delete("/runs/{run_id}", status_code=204)
def delete_run(run_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    run = db.get(Run, run_id)
    if run is None:
        raise APIError(404, "RUN_NOT_FOUND", f"Run '{run_id}' was not found.", {"run_id": run_id})
    if user.role not in {"admin", "super_admin"} and run.owner_id != user.id:
        raise APIError(403, "FORBIDDEN", "You do not have access to this run.")
    if settings.store_uploads and run.source == "file":
        upload_dir = Path("storage") / "uploads" / run.id
        if upload_dir.exists():
            for path in upload_dir.iterdir():
                if path.is_file():
                    path.unlink()
            upload_dir.rmdir()
    db.delete(run)
    db.commit()
    return Response(status_code=204)


@router.get("/runs/{run_id}/sites/{site_id:path}")
def get_site_detail(run_id: str, site_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    run = db.get(Run, run_id)
    if run is None:
        raise APIError(404, "RUN_NOT_FOUND", f"Run '{run_id}' was not found.", {"run_id": run_id})
    if user.role not in {"admin", "super_admin"} and run.owner_id != user.id:
        raise APIError(403, "FORBIDDEN", "You do not have access to this run.")
    result = db.scalar(select(SiteResult).where(SiteResult.run_id == run_id, SiteResult.site_id == site_id))
    if result is None:
        raise APIError(
            404,
            "SITE_NOT_FOUND",
            f"Site '{site_id}' was not found in run '{run_id}'.",
            {"run_id": run_id, "site_id": site_id},
        )
    return to_jsonable(result.explanation)
