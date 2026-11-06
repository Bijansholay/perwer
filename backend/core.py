"""Shared logic for training and serving the mast power early-warning model.

Everything here works on *daily site records*. A "decision day" is the latest day for
which data exists; the model estimates the chance of an outage in the next `n_ahead`
days using only data up to and including that day (no future information).
"""
import warnings

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore", category=pd.errors.PerformanceWarning)

DEFAULT_CFG = dict(
    site_col="IHS Site ID", day_col="Day", down_col="SiteDown H", topo_col="Final Design Topology",
    date_format="%d/%m/%Y",      # day first: 01/04/2026 = 1 April 2026
    down_threshold_h=0.0,        # any recorded downtime counts as an outage
    n_ahead=1,                   # predict an outage on any of the next N days
    min_history_days=7,
    include_outage_history=True,
    compact=True,                # drop raw same-day columns that duplicate engineered features
)

DYN_ALL = ["Grid RH", "Grid KWh", "Grid Availability Hr", "Gen RH", "Gen KWh", "Generator Working H",
           "SiteOnBattery RH", "BatteryCharge KWh", "BatteryDischarge KWh", "Solar RH", "SolarWithBB RH",
           "SolarWithGrid RH", "SolarWithGen RH", "Solar KWh", "TotalPower RH", "TotalPower KWh", "SiteDown H",
           "Total Hours", "No Comm. H", "Network Availability H", "Tenants KWh", "AVG Tenants KW",
           "TotalDC KWh", "AVG TotalDC KW", "EnergySurplus KWh", "FuelConsumption L (W Drop)",
           "FuelConsumption L (W/O Drop)", "Fuel Drop L", "Refuel L", "FuelConsumptionRate L/h (W/O Drop)",
           "Fuel Level L", "Total AC Supply KWh", "Total DC Supply KWh", "TotalRectifier KWh"]
KEEP_RAW = ["Fuel Level L", "AVG TotalDC KW", "Refuel L"]
# raw columns a person can realistically type in by hand (others are optional)
MANUAL_COLS = ["Generator Working H", "Gen KWh", "SiteOnBattery RH", "BatteryDischarge KWh", "BatteryCharge KWh",
               "Solar RH", "Solar KWh", "AVG TotalDC KW", "FuelConsumption L (W/O Drop)", "Fuel Level L", "Refuel L",
               "No Comm. H", "Network Availability H", "SiteDown H", "Total Hours"]

HIST_PREFIXES = ("down_", "SiteDown H", "outage_", "days_since_outage",
                 "TotalPower RH", "Network Availability H", "net_unavail_share")
ROLL_BASE = ["grid_avail_share", "battery_share", "gen_share", "solar_share", "no_comm_share", "net_unavail_share",
             "down_share", "BatteryDischarge KWh", "FuelConsumption L (W/O Drop)", "AVG TotalDC KW", "Fuel Level L",
             "Grid KWh", "gen_load_kw", "fuel_l_per_kwh", "solar_yield", "EnergySurplus KWh"]


def is_hist(c):
    return c.startswith(HIST_PREFIXES)


# ----------------------------------------------------------------------------- data preparation
def parse_days(s, fmt, allow_future=False):
    if pd.api.types.is_datetime64_any_dtype(s):
        out = pd.to_datetime(s)
    else:
        t = s.astype(str).str.strip().str[:10]
        out = pd.to_datetime(t, format=fmt, errors="coerce")
        bad = out.isna()
        if bad.any():
            out = out.fillna(pd.to_datetime(t[bad], dayfirst=True, errors="coerce"))
        if out.isna().any():
            raise ValueError(f"{int(out.isna().sum())} 'Day' values could not be read, e.g. {t[out.isna()].head(5).tolist()}. "
                             f"Expected format {fmt}.")
    out = out.dt.normalize()
    if not allow_future and out.max() > pd.Timestamp.today().normalize():
        raise ValueError(f"Dates run to {out.max().date()}, which is in the future. Check the day/month order.")
    return out


def make_schema(raw, cfg):
    raw = raw.copy()
    raw.columns = raw.columns.str.strip()
    static_cat = [c for c in [cfg["topo_col"], "Solution Topology (Ops)", "PowerTopology"] if c in raw.columns]
    static_num = [c for c in ["Batt #", "Batt Capacity", "Solar Panels"] if c in raw.columns]
    dyn = [c for c in DYN_ALL if c in raw.columns and raw[c].nunique(dropna=True) > 1]
    const = [c for c in DYN_ALL if c in raw.columns and c not in dyn]
    return dict(static_cat=static_cat, static_num=static_num, dyn_cols=dyn, const_cols=const)


def prepare(df_in, cfg, schema):
    """One row per site per calendar day (missing days inserted as empty rows)."""
    sc, dc = cfg["site_col"], cfg["day_col"]
    df = df_in.copy()
    df.columns = df.columns.str.strip()
    if sc not in df.columns:
        df[sc] = "SITE"
    static = schema["static_cat"] + schema["static_num"]
    for c in static + schema["dyn_cols"]:
        if c not in df.columns:
            df[c] = np.nan
    df[dc] = parse_days(df[dc], cfg["date_format"])
    df = df.sort_values([sc, dc]).drop_duplicates([sc, dc], keep="last")
    parts = []
    for site, g in df.groupby(sc):
        idx = pd.date_range(g[dc].min(), g[dc].max(), freq="D")
        g = g.assign(observed=True).set_index(dc).reindex(idx)
        g.index.name = dc
        g["observed"] = g["observed"].fillna(False).astype(bool)
        g[sc] = site
        g[static] = g[static].ffill().bfill()
        parts.append(g.reset_index())
    return pd.concat(parts, ignore_index=True).sort_values([sc, dc]).reset_index(drop=True)


# ----------------------------------------------------------------------------- features
def build_features(d_in, cfg, schema):
    """All features use data up to and including each row's day (causal)."""
    sc, dc, dwn = cfg["site_col"], cfg["day_col"], cfg["down_col"]
    dyn_cols, static_cat, static_num = schema["dyn_cols"], schema["static_cat"], schema["static_num"]
    d = d_in.sort_values([sc, dc]).reset_index(drop=True)
    site = d[sc]
    F = pd.DataFrame(index=d.index)

    def roll(x, w, fn, minp):
        return getattr(x.groupby(site).rolling(w, min_periods=minp), fn)().reset_index(level=0, drop=True).reindex(F.index)

    for c in dyn_cols:
        F[c] = d[c].astype(float)
    th = d["Total Hours"].where(d["Total Hours"] > 0, 24.0) if "Total Hours" in d else pd.Series(24.0, index=d.index)
    gen_h = "Generator Working H" if "Generator Working H" in dyn_cols else ("Gen RH" if "Gen RH" in dyn_cols else None)
    shares = {"grid_avail_share": "Grid Availability Hr", "grid_rh_share": "Grid RH", "gen_share": gen_h,
              "battery_share": "SiteOnBattery RH", "solar_share": "Solar RH", "no_comm_share": "No Comm. H", "down_share": dwn}
    for name, col in shares.items():
        if col and col in dyn_cols:
            F[name] = (d[col] / th).clip(0, 1)
    if "Network Availability H" in dyn_cols:
        F["net_unavail_share"] = (1 - d["Network Availability H"] / th).clip(0, 1)

    if gen_h and {"Gen KWh"} <= set(dyn_cols):
        F["gen_load_kw"] = F["Gen KWh"] / F[gen_h].where(F[gen_h] > 0)
    if {"FuelConsumption L (W/O Drop)", "Gen KWh"} <= set(dyn_cols):
        F["fuel_l_per_kwh"] = F["FuelConsumption L (W/O Drop)"] / F["Gen KWh"].where(F["Gen KWh"] > 0)
    if "Solar KWh" in dyn_cols and "Solar Panels" in d:
        F["solar_yield"] = d["Solar KWh"] / d["Solar Panels"].where(d["Solar Panels"] > 0)

    down_flag = (d[dwn] > cfg["down_threshold_h"]).astype(float).where(d[dwn].notna())
    F["down_flag"] = down_flag

    base = [c for c in ROLL_BASE if c in F.columns]
    if base:
        m3, m7 = roll(F[base], 3, "mean", 2), roll(F[base], 7, "mean", 4)
        m30, sd30 = roll(F[base], 30, "mean", 10), roll(F[base], 30, "std", 10)
        for c in base:
            F[f"{c}__m3"], F[f"{c}__m7"] = m3[c], m7[c]
            F[f"{c}__trend"] = m3[c] - m7[c]
            F[f"{c}__z30"] = (F[c] - m30[c]) / sd30[c].where(sd30[c] > 1e-9)
    if "grid_avail_share" in F:
        F["grid_avail_share__min7"] = roll(F["grid_avail_share"], 7, "min", 3)
    if "battery_share" in F:
        F["battery_share__max7"] = roll(F["battery_share"], 7, "max", 3)
        F["batt_heavy_days_7"] = roll((F["battery_share"] > 0.25).astype(float).where(F["battery_share"].notna()), 7, "sum", 4)
    if "gen_share" in F:
        F["gen_share__max7"] = roll(F["gen_share"], 7, "max", 3)
        F["gen_heavy_days_7"] = roll((F["gen_share"] > 0.5).astype(float).where(F["gen_share"].notna()), 7, "sum", 4)
    if "no_comm_share" in F:
        F["no_comm_share__max7"] = roll(F["no_comm_share"], 7, "max", 3)
    if "Grid Availability Hr" in dyn_cols:
        low = (d["Grid Availability Hr"] < 12).astype(float).where(d["Grid Availability Hr"].notna())
        F["low_grid_days_7"] = roll(low, 7, "sum", 4)

    if "Fuel Level L" in dyn_cols:
        fl = d["Fuel Level L"]
        F["fuel_chg_1d"], F["fuel_chg_3d"] = fl.groupby(site).diff(1), fl.groupby(site).diff(3)
        mx30 = roll(fl, 30, "max", 7)
        F["fuel_vs_max30"] = fl / mx30.where(mx30 > 0)
        if "FuelConsumption L (W/O Drop)__m7" in F:
            burn = F["FuelConsumption L (W/O Drop)__m7"]
            F["fuel_cover_days"] = (fl / burn.where(burn > 0)).clip(upper=60)
    if "Refuel L" in dyn_cols:
        last_rf = d[dc].where(d["Refuel L"] > 0).groupby(site).ffill()
        F["days_since_refuel"] = (d[dc] - last_rf).dt.days.clip(upper=90)
        F["refuels_30d"] = roll((d["Refuel L"] > 0).astype(float).where(d["Refuel L"].notna()), 30, "sum", 7)

    if {"Batt #", "Batt Capacity"} <= set(d.columns):
        cap = d["Batt #"] * d["Batt Capacity"]
        F["batt_cap_total"] = cap
        if "AVG TotalDC KW__m7" in F:
            F["batt_cap_per_kw"] = cap / F["AVG TotalDC KW__m7"].where(F["AVG TotalDC KW__m7"] > 0)
        if "BatteryDischarge KWh__m7" in F:
            F["discharge_per_cap"] = F["BatteryDischarge KWh__m7"] / cap.where(cap > 0)

    F["outage_days_7"], F["outage_days_30"] = roll(down_flag, 7, "sum", 4), roll(down_flag, 30, "sum", 10)
    last_out = d[dc].where(down_flag == 1).groupby(site).ffill()
    F["days_since_outage"] = (d[dc] - last_out).dt.days.clip(upper=90).fillna(90)
    F["obs_share_7"] = roll(d["observed"].astype(float), 7, "mean", 1)
    tgt = d[dc] + pd.Timedelta(days=cfg["n_ahead"])
    F["target_dow"], F["target_month"] = tgt.dt.dayofweek, tgt.dt.month

    F = F.copy()
    for c in static_num:
        F[c] = d[c].astype(float)
    for c in static_cat:
        F[c] = d[c].astype(str)
    if cfg["compact"]:
        F = F.drop(columns=[c for c in dyn_cols if c not in KEEP_RAW and c in F.columns])
    return d, F.replace([np.inf, -np.inf], np.nan)


def make_labels(d, cfg):
    """Target = outage on any of the next n_ahead days. Also returns a validity mask and a persistence score."""
    sc, dc = cfg["site_col"], cfg["day_col"]
    sd = d[cfg["down_col"]]
    flag = (sd > cfg["down_threshold_h"]).astype(float).where(sd.notna())
    n = cfg["n_ahead"]
    fut = pd.concat([flag.groupby(d[sc]).shift(-k) for k in range(1, n + 1)], axis=1).max(axis=1)
    obs_fut = pd.concat([d["observed"].groupby(d[sc]).shift(-k, fill_value=False) for k in range(1, n + 1)], axis=1).all(axis=1)
    valid = obs_fut & d["observed"] & (d.groupby(sc).cumcount() >= cfg["min_history_days"]) & fut.notna()
    r7 = flag.groupby(d[sc]).rolling(7, min_periods=1).mean().reset_index(level=0, drop=True).reindex(d.index)
    persist = flag.fillna(0) + r7.fillna(0) / 10
    return fut, valid, persist


# ----------------------------------------------------------------------------- readable names and subsystems
SUBSYSTEM_ORDER = ["Fuel", "Generator", "Battery", "Rectifier & DC load", "Solar", "Telemetry", "Outage history", "Site design", "Calendar"]
_SUBSYSTEM_RULES = [
    ("Outage history", ("down_", "outage_", "days_since_outage", "SiteDown H", "TotalPower RH")),
    ("Telemetry", ("no_comm", "No Comm", "net_unavail", "Network Availability", "obs_share")),
    ("Calendar", ("target_",)),
    ("Generator", ("fuel_l_per_kwh", "gen_", "Gen ", "Generator", "FuelConsumptionRate")),
    ("Fuel", ("fuel", "Fuel", "refuel", "Refuel", "FuelConsumption")),
    ("Solar", ("solar", "Solar")),
    ("Battery", ("batt", "Batt", "battery", "Battery", "discharge", "Discharge")),
    ("Rectifier & DC load", ("Rectifier", "rect", "TotalDC", "Tenants", "AVG TotalDC", "EnergySurplus", "Supply")),
    ("Site design", ("Final Design", "Topology", "PowerTopology")),
]


def subsystem_of(feature):
    for name, keys in _SUBSYSTEM_RULES:
        if any(k in feature for k in keys):
            return name
    return "Site design"


_SUFFIX = {"__m3": " (3-day avg)", "__m7": " (7-day avg)", "__trend": " (recent trend)", "__z30": " (vs own 30-day norm)",
           "__min7": " (7-day min)", "__max7": " (7-day max)"}
_NAMES = {"fuel_cover_days": "Fuel cover (days)", "fuel_vs_max30": "Fuel level vs recent max", "fuel_chg_1d": "Fuel change, 1 day",
          "fuel_chg_3d": "Fuel change, 3 days", "days_since_refuel": "Days since last refuel", "refuels_30d": "Refuels in last 30 days",
          "battery_share": "Share of day on battery", "gen_share": "Share of day generator ran", "solar_share": "Share of day with solar",
          "grid_avail_share": "Grid availability", "no_comm_share": "Share of day with no comms", "net_unavail_share": "Network unavailable share",
          "down_share": "Share of day down", "down_flag": "Outage yesterday", "gen_load_kw": "Generator output per run hour (kW)",
          "fuel_l_per_kwh": "Fuel per kWh generated (L/kWh)", "solar_yield": "Solar yield per panel", "batt_cap_total": "Total battery capacity",
          "batt_cap_per_kw": "Battery capacity per kW of load", "discharge_per_cap": "Battery discharge per unit capacity",
          "batt_heavy_days_7": "Heavy-battery days (last 7)", "gen_heavy_days_7": "Heavy-generator days (last 7)",
          "outage_days_7": "Outage days (last 7)", "outage_days_30": "Outage days (last 30)", "days_since_outage": "Days since last outage",
          "obs_share_7": "Data completeness (last 7 days)", "target_dow": "Day of week", "target_month": "Month",
          "low_grid_days_7": "Low-grid days (last 7)"}


def pretty(feature):
    suf = ""
    for k, v in _SUFFIX.items():
        if feature.endswith(k):
            feature, suf = feature[: -len(k)], v
            break
    return _NAMES.get(feature, feature) + suf


CHECKLIST = {
    "Fuel": ["Fuel exhaustion: confirm tank level and the date of the last refuel; schedule a refuel if cover is under 2 days.",
             "Fuel loss: compare the drop in fuel level with generator burn to rule out a leak or theft."],
    "Generator": ["GEN-1 Alternator: output drifting down while the engine runs; load-test and check excitation.",
                  "GEN-2 AVR: voltage instability under steady load; check the regulator.",
                  "GEN-3 Engine: fuel per kWh rising; service injectors, filters and cooling.",
                  "GEN-4 Circuit breaker: generator running with no output; inspect the breaker and ATS.",
                  "GEN-5 Low oil pressure: unexpected shutdowns; check oil level and pressure."],
    "Battery": ["BATT-1 Battery failure / BATT-6 internal resistance: test capacity and impedance of the bank.",
                "BATT-2 Fuse: check each string carries current during discharge.",
                "BATT-3/BATT-5 Overcharge and thermal risk: check charge voltage and battery temperature.",
                "BATT-4 Deep discharge: prolonged battery operation; dispatch fuel or a technician before low-voltage disconnect."],
    "Rectifier & DC load": ["RECT-1 Module failure: check module alarms and DC output against load.",
                            "RECT-2 Total rectifier failure: confirm the rectifier is delivering while AC is present.",
                            "RECT-4 DC bus: inspect busbars, breakers and distribution for loose or hot connections.",
                            "Load growth: confirm the load still fits generator and battery capacity."],
    "Solar": ["Solar yield below normal: inspect panels, shading, wiring and the charge controller."],
    "Telemetry": ["RECT-3 Controller / communications: check the gateway, SIM and power to the controller; missing data weakens every other warning."],
    "Outage history": ["Repeat outages: review the root cause of the previous outage and confirm it was fixed."],
    "Site design": ["Structural risk for this design: review battery and generator sizing against current load."],
    "Calendar": [],
}



# ----------------------------------------------------------------------------- model wrappers
# Every algorithm exposes the same interface so any of them can be saved, scored and explained in the app:
#   fit(X, y) -> self | predict_proba(X) -> P(outage) | contributions(X) -> DataFrame of per-feature effects (log-odds)
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler


def _clip5(a):
    return np.clip(a, -5, 5)


class LogisticModel:
    """Regularised logistic regression. Transparent and hard to overfit; the usual winner when outages are rare."""
    complexity = 1

    def __init__(self, feature_cols, cat_cols, C=0.1, name=None):
        self.feature_cols, self.cat_cols, self.C = list(feature_cols), [c for c in cat_cols if c in feature_cols], C
        self.num_cols = [c for c in self.feature_cols if c not in self.cat_cols]
        self.name = name or f"Logistic regression (C={C})"

    def fit(self, X, y):
        num = Pipeline([("imp", SimpleImputer(strategy="median", keep_empty_features=True)), ("sc", StandardScaler()),
                        ("clip", FunctionTransformer(_clip5))])
        parts = [("num", num, self.num_cols)]
        if self.cat_cols:
            parts.append(("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), self.cat_cols))
        self.pre = ColumnTransformer(parts, sparse_threshold=0)
        Xt = self.pre.fit_transform(X[self.feature_cols])
        self.clf = LogisticRegression(C=self.C, max_iter=5000).fit(Xt, np.asarray(y))
        sizes = [1] * len(self.num_cols)
        if self.cat_cols:
            sizes += [len(cat) for cat in self.pre.named_transformers_["cat"].categories_]
        self.groups = np.repeat(np.arange(len(sizes)), sizes)
        self.group_names = self.num_cols + self.cat_cols
        return self

    def predict_proba(self, X):
        return self.clf.predict_proba(self.pre.transform(X[self.feature_cols]))[:, 1]

    def contributions(self, X):
        contrib = self.pre.transform(X[self.feature_cols]) * self.clf.coef_[0]
        out = np.zeros((len(X), len(self.group_names)))
        for g in range(len(self.group_names)):
            out[:, g] = contrib[:, self.groups == g].sum(axis=1)
        return pd.DataFrame(out, index=X.index, columns=self.group_names)[self.feature_cols]


class LGBMModel:
    """Gradient-boosted trees (LightGBM); handles missing values and interactions natively."""
    def __init__(self, feature_cols, cat_cols, cat_dtypes, params=None, name="LightGBM", complexity=3):
        self.feature_cols, self.cat_dtypes, self.name, self.complexity = list(feature_cols), cat_dtypes, name, complexity
        self.params = dict(n_estimators=150, learning_rate=0.05, num_leaves=7, min_child_samples=20, subsample=0.8,
                           subsample_freq=1, colsample_bytree=0.5, reg_lambda=5.0, random_state=42, verbose=-1, n_jobs=-1)
        self.params.update(params or {})

    def _conv(self, X):
        X = X[self.feature_cols].copy()
        for c, t in self.cat_dtypes.items():
            if c in X:
                X[c] = X[c].astype(str).astype(t)
        return X

    def fit(self, X, y):
        import lightgbm as lgb
        self.m = lgb.LGBMClassifier(**self.params).fit(self._conv(X), np.asarray(y))
        return self

    def predict_proba(self, X):
        return self.m.predict_proba(self._conv(X))[:, 1]

    def contributions(self, X):
        return pd.DataFrame(self.m.predict(self._conv(X), pred_contrib=True)[:, :-1], index=X.index, columns=self.feature_cols)


class CatBoostModel:
    """CatBoost: ordered boosting and native categorical handling; often strong on small tabular data."""
    complexity = 4

    def __init__(self, feature_cols, cat_cols, name="CatBoost"):
        self.feature_cols, self.cat_cols, self.name = list(feature_cols), [c for c in cat_cols if c in feature_cols], name

    def _conv(self, X):
        X = X[self.feature_cols].copy()
        for c in self.cat_cols:
            X[c] = X[c].astype(str)
        return X

    def _pool(self, X, y=None):
        from catboost import Pool
        return Pool(self._conv(X), y, cat_features=[self.feature_cols.index(c) for c in self.cat_cols])

    def fit(self, X, y):
        from catboost import CatBoostClassifier
        self.m = CatBoostClassifier(iterations=300, depth=4, learning_rate=0.05, l2_leaf_reg=10, random_seed=42,
                                    verbose=0, allow_writing_files=False, thread_count=-1)
        self.m.fit(self._pool(X, np.asarray(y)))
        return self

    def predict_proba(self, X):
        return self.m.predict_proba(self._pool(X))[:, 1]

    def contributions(self, X):
        v = self.m.get_feature_importance(self._pool(X), type="ShapValues")[:, :-1]
        return pd.DataFrame(v, index=X.index, columns=self.feature_cols)


class EnsembleModel:
    """Average of several models (probabilities and per-feature effects). Often the most stable choice on small data."""
    def __init__(self, models, name):
        self.models, self.name = models, name
        self.complexity = 5
        self.feature_cols = models[0].feature_cols

    def fit(self, X, y):
        for m in self.models:
            m.fit(X, y)
        return self

    def predict_proba(self, X):
        return np.mean([m.predict_proba(X) for m in self.models], axis=0)

    def contributions(self, X):
        return sum(m.contributions(X) for m in self.models) / len(self.models)


def calibrate(p, cal):
    """Map raw scores to probabilities with a Platt (sigmoid) fit made on out-of-sample predictions."""
    if not cal:
        return np.asarray(p, float)
    z = np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))
    return 1 / (1 + np.exp(-(cal["a"] * z + cal["b"])))


# ----------------------------------------------------------------------------- scoring
def level_from(p, thresholds):
    return "High" if p >= thresholds["high"] else ("Elevated" if p >= thresholds["elevated"] else "Normal")


def anomaly_level(s, thr):
    return "Very unusual" if s >= thr["very"] else ("Unusual" if s >= thr["unusual"] else "Typical")


def score(art, raw_df):
    """Score the latest observed day of every site in `raw_df`. Returns a result dict used by the UI."""
    cfg, schema = art["cfg"], art["schema"]
    sc, dc = cfg["site_col"], cfg["day_col"]
    d, F = build_features(prepare(raw_df, cfg, schema), cfg, schema)
    last = d[d["observed"]].groupby(sc).tail(1).index
    Xf = F.loc[last]
    p = calibrate(art["model"].predict_proba(Xf), art.get("calibration"))
    contrib = art["model"].contributions(Xf).values
    an = art["anom"]
    Xn = pd.DataFrame(an["imputer"].transform(F.loc[last, an["num_cols"]]), columns=an["num_cols"], index=last)
    a = -an["model"].score_samples(Xn.values)
    sorted_p = art["ref_scores"]
    pct = np.searchsorted(sorted_p, p, side="right") / len(sorted_p) * 100
    rows = []
    for j, i in enumerate(last):
        pos = np.clip(contrib[j], 0, None)
        sh = pd.Series(pos, index=art["feature_cols"]).groupby(lambda f: subsystem_of(f)).sum()
        tot = float(sh.sum())
        top_area = sh.idxmax() if tot > 0 else "None"
        order = np.argsort(-contrib[j])[:3]
        rows.append({
            "Site": d.at[i, sc], "As of": d.at[i, dc].date(), "Risk level": level_from(p[j], art["thresholds"]),
            "Risk score (%)": round(float(p[j]) * 100, 1), "Percentile vs history": round(float(pct[j]), 0),
            "Unusual behaviour": anomaly_level(a[j], an["thresholds"]), "Main area": top_area,
            "Top drivers": "; ".join(pretty(art["feature_cols"][k]) for k in order if contrib[j][k] > 0) or "-",
            "_row": i})
    table = pd.DataFrame(rows)
    order_rank = {"High": 0, "Elevated": 1, "Normal": 2}
    table = table.assign(_o=table["Risk level"].map(order_rank)).sort_values(["_o", "Risk score (%)"], ascending=[True, False]).drop(columns="_o").reset_index(drop=True)
    return dict(d=d, F=F, last=last, p=p, contrib=contrib, anom=a, table=table, art=art)


def explain(res, row_index):
    """Detailed explanation for one scored site-day (row_index = index into d / F)."""
    art, d, F = res["art"], res["d"], res["F"]
    cfg, sc = art["cfg"], art["cfg"]["site_col"]
    j = list(res["last"]).index(row_index)
    contrib = pd.Series(res["contrib"][j], index=art["feature_cols"])
    vals = F.loc[row_index, art["feature_cols"]]
    drivers = pd.DataFrame({"Signal": [pretty(f) for f in contrib.index], "Effect on risk": contrib.values,
                            "Current value": [(f"{vals[f]:.4g}" if isinstance(vals[f], (int, float, np.floating, np.integer)) and pd.notna(vals[f]) else str(vals[f])) for f in contrib.index],
                            "Area": [subsystem_of(f) for f in contrib.index]})
    drivers = drivers.reindex(drivers["Effect on risk"].abs().sort_values(ascending=False).index).head(12)
    pos = contrib.clip(lower=0).groupby(lambda f: subsystem_of(f)).sum()
    shares = (pos / pos.sum() * 100).round(0) if pos.sum() > 0 else pos
    shares = shares[shares > 0].sort_values(ascending=False)

    # unusual readings versus similar sites (robust z-score by design topology)
    an = art["anom"]
    topo = str(d.at[row_index, cfg["topo_col"]]) if cfg["topo_col"] in d.columns else "ALL"
    base = an["baseline"].get(topo, an["baseline"]["ALL"])
    x = F.loc[row_index, an["num_cols"]].astype(float)
    z = ((x - base["median"]) / base["scale"]).replace([np.inf, -np.inf], np.nan).dropna()
    z = z[z.abs() >= 3].reindex(z[z.abs() >= 3].abs().sort_values(ascending=False).index).head(8)
    unusual = pd.DataFrame({"Reading": [pretty(f) for f in z.index], "Value": [round(float(x[f]), 3) for f in z.index],
                            "Typical (this design)": [round(float(base["median"][f]), 3) for f in z.index],
                            "Deviation (robust z)": z.round(1).values, "Area": [subsystem_of(f) for f in z.index]})

    site = d.at[row_index, sc]
    hist = d[(d[sc] == site)].tail(30)
    obs = int(hist["observed"].sum())
    key_cols = [c for c in MANUAL_COLS if c in art["schema"]["dyn_cols"]]
    missing = [c for c in key_cols if not (c in hist.columns and hist[c].notna().any())]
    notes = []
    if obs < 14:
        notes.append(f"Only {obs} days of history supplied; the model works best with 14 or more (rolling features need history).")
    if len(missing) > 0.3 * len(key_cols):
        notes.append(f"{len(missing)} of {len(key_cols)} key inputs are empty ({', '.join(missing[:5])}{'...' if len(missing) > 5 else ''}); "
                     "missing inputs make the score less reliable.")
    stale = (d[cfg["day_col"]].max() - d.at[row_index, cfg["day_col"]]).days
    if stale > 2:
        notes.append(f"This site's latest data is {stale} days older than the newest data in the file.")
    return dict(drivers=drivers, shares=shares, unusual=unusual, notes=notes, history=F.loc[hist.index],
                topo=topo, obs_days=obs, missing=missing)
