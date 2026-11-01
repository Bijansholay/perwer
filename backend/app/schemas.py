from pydantic import BaseModel

class SiteResult(BaseModel):
    site: str
    as_of_date: str
    risk_level: str            # High | Elevated | Normal
    risk_score_pct: float
    percentile: float
    unusual: str               # Very unusual | Unusual | Typical
    main_area: str
    top_drivers: str
