"""Convert pandas, NumPy and model-card values into strict JSON values."""

from __future__ import annotations

import math
from collections.abc import Mapping
from datetime import date, datetime
from typing import Any

import numpy as np
import pandas as pd


def to_jsonable(value: Any) -> Any:
    """Recursively convert common scientific Python values to JSON-safe data."""
    if value is None or value is pd.NA or value is pd.NaT:
        return None
    if isinstance(value, pd.Timestamp):
        return value.date().isoformat()
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, np.generic):
        return to_jsonable(value.item())
    if isinstance(value, np.ndarray):
        return to_jsonable(value.tolist())
    if isinstance(value, pd.DataFrame):
        return to_jsonable(value.to_dict(orient="records"))
    if isinstance(value, pd.Series):
        return to_jsonable(value.to_dict())
    if isinstance(value, Mapping):
        return {str(key): to_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_jsonable(item) for item in value]
    if isinstance(value, float) and not math.isfinite(value):
        return None
    # Handles Python numeric-like values (including Decimal) without coercing strings.
    if hasattr(value, "item") and callable(value.item):
        try:
            return to_jsonable(value.item())
        except (TypeError, ValueError):
            pass
    return value


def dataframe_records(frame: pd.DataFrame) -> list[dict[str, Any]]:
    """Serialize a DataFrame as a list of JSON-safe row objects."""
    return to_jsonable(frame.to_dict(orient="records"))


def model_card(card: Mapping[str, Any], demo: bool) -> dict[str, Any]:
    """Return the card with importance represented using the public API shape."""
    result = dict(card)
    importance = result.get("importance", []) or []
    result["importance"] = [
        {"signal": pair[0], "effect": pair[1]}
        for pair in importance
        if isinstance(pair, (list, tuple)) and len(pair) >= 2
    ]
    result["demo"] = demo
    return to_jsonable(result)
