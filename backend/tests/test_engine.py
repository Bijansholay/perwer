from app.engine import _compare_versions


def test_version_warnings_ignore_optional_catboost_and_python_patch(monkeypatch):
    versions = {"python": "3.12.7", "catboost": "1.2.10"}
    monkeypatch.setattr("app.engine._installed_version", lambda name: {"python": "3.12.0", "catboost": None}[name])

    warnings = _compare_versions({"card": {"selected_model": "LightGBM", "versions": versions}})

    assert warnings == []


def test_version_warnings_keep_missing_catboost_for_catboost_model(monkeypatch):
    monkeypatch.setattr("app.engine._installed_version", lambda _name: None)

    warnings = _compare_versions({"card": {"selected_model": "CatBoostClassifier", "versions": {"catboost": "1.2.10"}}})

    assert len(warnings) == 1
    assert "catboost" in warnings[0]
    assert "not installed" in warnings[0]


def test_python_minor_version_difference_still_warns(monkeypatch):
    monkeypatch.setattr("app.engine._installed_version", lambda _name: "3.13.0")

    warnings = _compare_versions({"card": {"versions": {"python": "3.12.7"}}})

    assert len(warnings) == 1
    assert "expects 3.12.7" in warnings[0]
