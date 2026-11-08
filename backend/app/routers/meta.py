import csv
from datetime import datetime
from io import StringIO

import core
from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.engine import load_artifact

router = APIRouter()

_LEVELS = [
    {
        "level": "High",
        "color": "#d62728",
        "action": "Prioritise this site for inspection or fuel/technician dispatch today.",
    },
    {
        "level": "Elevated",
        "color": "#ff9f1c",
        "action": "Add to this week's checks and watch the trend.",
    },
    {
        "level": "Normal",
        "color": "#2ca02c",
        "action": "No action from the AI; keep monitoring.",
    },
]

_LIMITS = [
    "Sees daily totals only; it cannot identify the cause or exact time of a future outage.",
    "Risk levels are relative to the model's own validation history and are not guarantees.",
    "Rare outage events mean scores can be wrong, including for sites that appear low risk.",
]


@router.get("/meta")
def meta():
    artifact = load_artifact()
    return {
        "demo": bool(artifact.get("demo", False)),
        "horizon_days": artifact["cfg"]["n_ahead"],
        "levels": _LEVELS,
        "checklists": core.CHECKLIST,
        "limits": _LIMITS,
    }


@router.get("/template")
def template():
    artifact = load_artifact()
    cfg, schema = artifact["cfg"], artifact["schema"]
    columns = list(
        dict.fromkeys(
            [
                cfg["site_col"],
                cfg["day_col"],
                *schema.get("static_cat", []),
                *schema.get("static_num", []),
                *schema.get("dyn_cols", []),
                *schema.get("const_cols", []),
            ]
        )
    )
    defaults_cat = artifact.get("defaults_cat", {})
    all_defaults = defaults_cat.get("ALL", {}) if isinstance(defaults_cat, dict) else {}
    topology = all_defaults.get(cfg.get("topo_col"))
    defaults = defaults_cat.get(topology, all_defaults) if isinstance(defaults_cat, dict) else {}
    typicals = artifact.get("typical", {})
    typical = typicals.get(topology, typicals.get("ALL", {})) if isinstance(typicals, dict) else {}

    sample = []
    for column in columns:
        if column == cfg["site_col"]:
            sample.append("EXAMPLE-SITE")
        elif column == cfg["day_col"]:
            sample.append(datetime.now().strftime(cfg["date_format"]))
        elif column in defaults:
            sample.append(defaults[column])
        else:
            sample.append(typical.get(column, ""))

    output = StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(columns)
    writer.writerow(sample)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="mast_power_template.csv"'},
    )
