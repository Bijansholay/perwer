from datetime import date, timedelta

import pandas as pd
import pytest

from app.engine import load_artifact
from app.validation import APIError, validate_frame


@pytest.fixture(scope="module")
def artifact():
    return load_artifact()


def test_required_columns_and_feature_warnings(artifact):
    cfg = artifact["cfg"]
    with pytest.raises(APIError) as error:
        validate_frame(pd.DataFrame({cfg["site_col"]: ["X"]}), artifact)
    assert error.value.code == "MISSING_COLUMNS"
    assert cfg["day_col"] in error.value.details["missing"]

    start = date(2026, 6, 1)
    dates = [(start + timedelta(days=offset)).strftime(cfg["date_format"]) for offset in range(7)]
    data = pd.DataFrame({cfg["site_col"]: ["X"] * 7, cfg["day_col"]: dates})
    _, warnings = validate_frame(data, artifact)
    assert any("Fuel Level L" in warning for warning in warnings)


def test_bad_dates_are_reported(artifact):
    cfg = artifact["cfg"]
    data = pd.DataFrame({cfg["site_col"]: ["X"], cfg["day_col"]: ["not-a-date"]})
    with pytest.raises(APIError) as error:
        validate_frame(data, artifact)
    assert error.value.code == "BAD_DATES"
    assert "not-a-date" in error.value.details["reason"]


def test_future_dates_are_reported(artifact):
    cfg = artifact["cfg"]
    future = (date.today() + timedelta(days=5)).strftime(cfg["date_format"])
    data = pd.DataFrame({cfg["site_col"]: ["X"], cfg["day_col"]: [future]})
    with pytest.raises(APIError) as error:
        validate_frame(data, artifact)
    assert error.value.code == "FUTURE_DATES"


def test_no_site_with_minimum_history_is_rejected(artifact):
    cfg = artifact["cfg"]
    data = pd.DataFrame({cfg["site_col"]: ["X"], cfg["day_col"]: ["01/06/2026"]})
    with pytest.raises(APIError) as error:
        validate_frame(data, artifact)
    assert error.value.code == "NO_SCORABLE_SITES"
