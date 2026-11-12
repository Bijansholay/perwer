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


def test_short_site_history_adds_minimum_and_recommended_warnings(artifact):
    cfg = artifact["cfg"]
    dates = [date(2026, 6, 1) + timedelta(days=offset) for offset in range(14)]
    rows = [
        {cfg["site_col"]: site, cfg["day_col"]: day.strftime(cfg["date_format"])}
        for site, count in (("SHORT-A", 3), ("VALID-B", 7))
        for day in dates[:count]
    ]

    _, warnings = validate_frame(pd.DataFrame(rows), artifact)

    assert any("1 site has fewer than 7 days of history" in warning and "SHORT-A" in warning for warning in warnings)
    assert any("2 sites have fewer than 14 days of history" in warning and "SHORT-A, VALID-B" in warning for warning in warnings)


def test_sites_with_recommended_history_add_no_short_history_warning(artifact):
    cfg = artifact["cfg"]
    dates = [date(2026, 6, 1) + timedelta(days=offset) for offset in range(14)]
    rows = [
        {cfg["site_col"]: site, cfg["day_col"]: day.strftime(cfg["date_format"])}
        for site in ("A", "B")
        for day in dates
    ]

    _, warnings = validate_frame(pd.DataFrame(rows), artifact)

    assert not any("days of history" in warning for warning in warnings)
