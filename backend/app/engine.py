"""Load and expose the trained artifact used by the scoring API."""

from __future__ import annotations

import logging
import sys
from importlib import metadata
from pathlib import Path
from typing import Any

import joblib

from app.config import settings

logger = logging.getLogger(__name__)

# Set once during application startup and reused by every request.
ART: dict[str, Any] | None = None
VERSION_WARNINGS: list[str] = []

_DISTRIBUTION_NAMES = {
    "sklearn": "scikit-learn",
    "scikit-learn": "scikit-learn",
    "python": "python",
}


def _installed_version(name: str) -> str | None:
    if name == "python":
        return ".".join(str(part) for part in sys.version_info[:3])
    distribution = _DISTRIBUTION_NAMES.get(name.lower(), name)
    try:
        return metadata.version(distribution)
    except metadata.PackageNotFoundError:
        return None


def _compare_versions(artifact: dict[str, Any]) -> list[str]:
    card = artifact.get("card", {})
    expected = card.get("versions", {})
    if not isinstance(expected, dict):
        return ["Model card versions are not a mapping; installed versions could not be compared."]

    warnings: list[str] = []
    for name, expected_version in expected.items():
        actual = _installed_version(str(name))
        if actual is None:
            if str(name).lower() == "catboost" and "catboost" not in str(card.get("selected_model", "")).lower():
                continue
            warnings.append(f"{name}: artifact expects {expected_version}, but the package is not installed.")
        elif str(name).lower() == "python" and _same_major_minor(actual, expected_version):
            continue
        elif str(actual) != str(expected_version):
            warnings.append(f"{name}: artifact expects {expected_version}, installed version is {actual}.")
    return warnings


def _same_major_minor(actual: Any, expected: Any) -> bool:
    actual_parts = str(actual).split(".")
    expected_parts = str(expected).split(".")
    return len(actual_parts) >= 2 and len(expected_parts) >= 2 and actual_parts[:2] == expected_parts[:2]


def load_artifact() -> dict[str, Any]:
    """Load the trusted training artifact once; fail startup with a clear error."""
    global ART, VERSION_WARNINGS
    if ART is not None:
        return ART

    path = Path(settings.model_path).expanduser()
    if not path.is_file():
        raise RuntimeError(f"Model artifact not found at '{path}'. Set MODEL_PATH to a trusted training artifact.")
    try:
        loaded = joblib.load(path)
    except Exception as exc:
        raise RuntimeError(f"Could not load model artifact at '{path}': {exc}") from exc

    if not isinstance(loaded, dict):
        raise RuntimeError(f"Model artifact at '{path}' must contain a dictionary.")
    ART = loaded
    VERSION_WARNINGS = _compare_versions(ART)
    for warning in VERSION_WARNINGS:
        logger.warning("Model dependency version mismatch: %s", warning)
    return ART


def health_info() -> dict[str, Any]:
    artifact = ART
    return {
        "status": "ok" if artifact is not None else "not_ready",
        "artifact_loaded": artifact is not None,
        "demo": artifact.get("demo") if artifact is not None else None,
        "versions": artifact.get("card", {}).get("versions", {}) if artifact is not None else {},
        "version_warnings": list(VERSION_WARNINGS),
    }


def score_df(raw_df):
    import core

    return core.score(load_artifact(), raw_df)


def explain_site(result, row_index):
    """Call the shared core explanation for one row of an already-scored result."""
    import core

    return core.explain(result, row_index)
