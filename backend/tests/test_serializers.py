import json
from datetime import date, datetime

import numpy as np
import pandas as pd

from app.serializers import dataframe_records, model_card, to_jsonable


def test_to_jsonable_converts_numpy_pandas_dates_and_non_finite_values():
    value = {
        "integer": np.int64(7),
        "float": np.float64(1.25),
        "nan": np.nan,
        "infinity": np.inf,
        "timestamp": pd.Timestamp("2026-06-30 12:45:00"),
        "date": date(2026, 6, 30),
        "datetime": datetime(2026, 6, 30, 12, 45),
        "missing": pd.NA,
        "array": np.array([1, np.nan]),
    }

    clean = to_jsonable(value)
    assert clean == {
        "integer": 7,
        "float": 1.25,
        "nan": None,
        "infinity": None,
        "timestamp": "2026-06-30",
        "date": "2026-06-30",
        "datetime": "2026-06-30T12:45:00",
        "missing": None,
        "array": [1.0, None],
    }
    json.dumps(clean, allow_nan=False)


def test_dataframe_records_sanitizes_values():
    frame = pd.DataFrame({"day": [pd.Timestamp("2026-06-30")], "score": [np.inf]})
    assert dataframe_records(frame) == [{"day": "2026-06-30", "score": None}]


def test_model_card_changes_importance_shape_and_sanitizes_nan():
    result = model_card(
        {"importance": [("Battery signal", np.float64(0.3)), ("Missing", np.nan)], "metric": np.nan},
        demo=True,
    )
    assert result == {
        "importance": [
            {"signal": "Battery signal", "effect": 0.3},
            {"signal": "Missing", "effect": None},
        ],
        "metric": None,
        "demo": True,
    }
    json.dumps(result, allow_nan=False)
