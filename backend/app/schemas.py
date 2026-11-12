"""Pydantic response contracts for scoring and site explanations."""

from typing import Literal

from pydantic import BaseModel, Field

RiskLevel = Literal["High", "Elevated", "Normal"]


class ModelSummary(BaseModel):
    demo: bool
    selected_model: str | None
    trained_at: str | None


class ScoreSummary(BaseModel):
    rows: int
    sites: int
    high: int
    elevated: int
    normal: int
    unusual: int
    as_of_min: str
    as_of_max: str


class WatchlistSite(BaseModel):
    site: str
    as_of: str
    risk_level: RiskLevel
    risk_score_pct: float
    percentile: float
    unusual: str
    main_area: str
    top_drivers: list[str]


class ScoreResponse(BaseModel):
    run_id: str
    created_at: str
    model: ModelSummary
    horizon_days: int
    summary: ScoreSummary
    warnings: list[str]
    sites: list[WatchlistSite]
    latency_ms: int


class Driver(BaseModel):
    signal: str
    effect: float
    current_value: str
    area: str


class AreaShare(BaseModel):
    area: str
    percent: float


class UnusualReading(BaseModel):
    reading: str
    value: float
    typical: float
    deviation: float
    area: str


class SiteHistory(BaseModel):
    dates: list[str]
    series: dict[str, list[float | None]]


class ValidationHit(BaseModel):
    level: RiskLevel
    days: int
    outage_rate: float
    base_rate_all: float


class SiteExplanation(BaseModel):
    site: str
    as_of: str
    topo: str
    obs_days: int
    risk_level: RiskLevel
    risk_score_pct: float
    percentile: float
    unusual: str
    main_area: str
    caption: str
    action: str
    drivers: list[Driver]
    shares: list[AreaShare]
    unusual_readings: list[UnusualReading]
    notes: list[str]
    missing_inputs: list[str]
    checklist: list[str]
    history: SiteHistory
    validation_hit: ValidationHit | None
    demo: bool
    warnings: list[str] = Field(default_factory=list)
