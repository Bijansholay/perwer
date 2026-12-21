"""Build the public site-detail payload using the shared core explanation."""

from __future__ import annotations

from typing import Any

from core import CHECKLIST

from app.engine import explain_site
from app.serializers import to_jsonable

ACTIONS = {
    "High": "Visit this site today: send fuel or a technician.",
    "Elevated": "Add this site to this week's checks and keep an eye on it.",
    "Normal": "No action needed. Keep monitoring.",
}

_HISTORY_COLUMNS = {
    "Fuel Level L": "fuel_level_l",
    "fuel_cover_days": "fuel_cover_days",
    "battery_share": "battery_share",
    "gen_share": "gen_share",
}


def build_site_explanation(result: dict[str, Any], table_row: dict[str, Any]) -> dict[str, Any]:
    """Convert core.explain output and score metadata to the stable API detail shape."""
    artifact = result["art"]
    cfg = artifact["cfg"]
    row_index = table_row["_row"]
    explanation = explain_site(result, row_index)
    score = float(table_row["Risk score (%)"])
    percentile = float(table_row["Percentile vs history"])
    score_text = f"{score:g}"
    percentile_text = f"{percentile:g}"
    level = str(table_row["Risk level"])
    site = str(table_row["Site"])
    as_of = result["d"].at[row_index, cfg["day_col"]]
    date_text = as_of.date().isoformat()
    horizon = cfg["n_ahead"]

    drivers = [
        {
            "signal": row["Signal"],
            "effect": row["Effect on risk"],
            "current_value": row["Current value"],
            "area": row["Area"],
        }
        for _, row in explanation["drivers"].iterrows()
    ]
    shares = [
        {"area": area, "percent": percent}
        for area, percent in explanation["shares"].items()
    ]
    unusual_readings = [
        {
            "reading": row["Reading"],
            "value": row["Value"],
            "typical": row["Typical (this design)"],
            "deviation": row["Deviation (robust z)"],
            "area": row["Area"],
        }
        for _, row in explanation["unusual"].iterrows()
    ]

    history_frame = explanation["history"]
    history_dates = result["d"].loc[history_frame.index, cfg["day_col"]]
    history_series = {
        output_name: history_frame[column].tolist()
        for column, output_name in _HISTORY_COLUMNS.items()
        if column in result["F"].columns
    }
    history = {
        "dates": [day.date().isoformat() for day in history_dates],
        "series": history_series,
    }

    card = artifact.get("card", {})
    level_hit = card.get("level_hits", {}).get(level, {})
    validation_hit = None
    if card.get("validated") is True and int(level_hit.get("days", 0)) >= 20:
        validation_hit = {
            "level": level,
            "days": level_hit["days"],
            "outage_rate": level_hit.get("outage_rate"),
            "base_rate_all": card.get("base_rate_all"),
        }

    detail = {
        "site": site,
        "as_of": date_text,
        "topo": explanation["topo"],
        "obs_days": explanation["obs_days"],
        "risk_level": level,
        "risk_score_pct": score,
        "percentile": percentile,
        "unusual": table_row["Unusual behaviour"],
        "main_area": table_row["Main area"],
        "caption": (
            f"{site} has a {level.lower()} risk of an outage "
            f"{'tomorrow' if horizon == 1 else f'in the next {horizon} days'} ({score_text}%). "
            f"That's higher than {percentile_text}% of past days."
        ),
        "action": ACTIONS.get(level, ACTIONS["Normal"]),
        "drivers": drivers,
        "shares": shares,
        "unusual_readings": unusual_readings,
        "notes": explanation["notes"],
        "missing_inputs": explanation["missing"],
        "checklist": CHECKLIST.get(str(table_row["Main area"]), []),
        "history": history,
        "validation_hit": validation_hit,
        "demo": bool(artifact.get("demo", False)),
    }
    return to_jsonable(detail)
