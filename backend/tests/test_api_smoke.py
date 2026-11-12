import csv
import json
from io import StringIO
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import quote

import pytest

from app.config import settings
from app.engine import load_artifact

DATA_FILE = Path(__file__).parent / "data" / "demo_data.csv"


def _upload(client):
    with DATA_FILE.open("rb") as file:
        return client.post("/api/v1/score", files={"file": ("demo_data.csv", file, "text/csv")})


def test_score_upload_and_persisted_site_detail(client):
    response = _upload(client)
    assert response.status_code == 200, response.text
    body = response.json()
    raw_rows = DATA_FILE.read_text(encoding="utf-8-sig").splitlines()
    distinct_sites = {line.split(",", 1)[0] for line in raw_rows[1:]}

    assert body["summary"]["sites"] == len(distinct_sites)
    assert body["model"]["demo"] is True
    assert body["sites"]
    assert all(site["risk_level"] in {"High", "Elevated", "Normal"} for site in body["sites"])
    assert all(0 <= site["risk_score_pct"] <= 100 for site in body["sites"])
    json.dumps(body, allow_nan=False)

    run_response = client.get(f"/api/v1/runs/{body['run_id']}")
    assert run_response.status_code == 200
    assert len(run_response.json()["sites"]) == body["summary"]["sites"]

    site_id = body["sites"][0]["site"]
    detail_response = client.get(f"/api/v1/runs/{body['run_id']}/sites/{site_id}")
    assert detail_response.status_code == 200
    detail = detail_response.json()
    assert detail["drivers"]
    assert detail["shares"]
    assert detail["history"]["dates"]
    assert detail["checklist"]
    assert detail["demo"] is True


def test_run_summary_date_range_uses_site_as_of_dates(client):
    response = _upload(client)
    assert response.status_code == 200, response.text
    body = response.json()
    site_dates = [site["as_of"] for site in body["sites"]]
    expected = {"as_of_min": min(site_dates), "as_of_max": max(site_dates)}
    assert {key: body["summary"][key] for key in expected} == expected

    saved = client.get(f"/api/v1/runs/{body['run_id']}")
    assert saved.status_code == 200
    saved_summary = saved.json()["summary"]
    assert {key: saved_summary[key] for key in expected} == expected


def test_site_id_with_slash_can_open_saved_detail(client):
    with DATA_FILE.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        rows = [row for row in reader if row["IHS Site ID"] == "DEMO-00"]
        columns = reader.fieldnames
    site_id = "LAG/IKJ-01"
    for row in rows:
        row["IHS Site ID"] = site_id
    output = StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=columns)
    writer.writeheader()
    writer.writerows(rows)
    response = client.post(
        "/api/v1/score",
        files={"file": ("slash-site.csv", output.getvalue().encode(), "text/csv")},
    )
    assert response.status_code == 200, response.text
    run_id = response.json()["run_id"]

    detail = client.get(f"/api/v1/runs/{run_id}/sites/{quote(site_id, safe='')}")
    assert detail.status_code == 200, detail.text
    assert detail.json()["site"] == site_id


def test_scoring_is_deterministic(client):
    first = _upload(client)
    second = _upload(client)
    assert first.status_code == second.status_code == 200
    first_scores = [(row["site"], row["risk_score_pct"]) for row in first.json()["sites"]]
    second_scores = [(row["site"], row["risk_score_pct"]) for row in second.json()["sites"]]
    assert first_scores == second_scores


def test_template_download_has_training_columns(client):
    response = client.get("/api/v1/template")
    assert response.status_code == 200
    assert "attachment" in response.headers["content-disposition"]
    assert "IHS Site ID" in response.text.splitlines()[0]
    assert "Day" in response.text.splitlines()[0]


def test_manual_form_returns_artifact_columns_and_defaults(client):
    response = client.get("/api/v1/manual-form")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["columns"]
    assert body["topologies"]
    for topology in body["topologies"]:
        assert topology in body["defaults"]
        assert set(body["defaults"][topology]) == set(body["columns"])
    assert body["site_col"] and body["day_col"] and body["topo_col"] and body["date_format"]


def test_manual_defaults_can_be_scored_for_site_explanation(client):
    form = client.get("/api/v1/manual-form").json()
    topology = form["topologies"][0]
    site_id = "MANUAL-TEST"
    today = date.today()
    rows = []
    for offset in range(14, 0, -1):
        row = {
            form["site_col"]: site_id,
            form["day_col"]: (today - timedelta(days=offset)).strftime(form["date_format"]),
            form["topo_col"]: topology,
            **form["defaults"][topology],
        }
        rows.append(row)
    response = client.post("/api/v1/score/explain", json={"rows": rows, "site_id": site_id})
    assert response.status_code == 200, response.text
    assert response.json()["site"] == site_id
    assert response.json()["risk_level"] in {"High", "Elevated", "Normal"}
    assert isinstance(response.json()["warnings"], list)


def test_configured_api_key_is_required(client, monkeypatch):
    monkeypatch.setattr(settings, "api_key", "test-secret")
    assert client.get("/api/v1/meta").status_code == 401
    assert client.get("/api/v1/meta", headers={"X-API-Key": "test-secret"}).status_code == 200
    assert client.get("/health").status_code == 200


@pytest.mark.parametrize(
    ("filename", "content", "expected_code"),
    [
        ("missing-day.csv", b"IHS Site ID,SiteDown H\nX,0\n", "MISSING_COLUMNS"),
        ("bad-date.csv", b"IHS Site ID,Day\nX,not-a-date\n", "BAD_DATES"),
        ("wrong.txt", b"IHS Site ID,Day\nX,01/06/2026\n", "UNSUPPORTED_FILE"),
    ],
)
def test_upload_validation_errors_use_api_error_shape(client, filename, content, expected_code):
    response = client.post("/api/v1/score", files={"file": (filename, content, "text/csv")})
    assert response.status_code in {415, 422}
    assert response.json()["error"]["code"] == expected_code
    assert set(response.json()["error"]) == {"code", "message", "details"}
    if expected_code == "MISSING_COLUMNS":
        error = response.json()["error"]
        assert "Day" in error["message"]
        assert error["details"]["missing"] == ["Day"]
        assert error["details"]["missing_columns"] == ["Day"]


def test_future_date_upload_is_rejected(client):
    fmt = load_artifact()["cfg"]["date_format"]
    future = (date.today() + timedelta(days=5)).strftime(fmt)
    content = f"IHS Site ID,Day\nX,{future}\n".encode()
    response = client.post("/api/v1/score", files={"file": ("future.csv", content, "text/csv")})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "FUTURE_DATES"
