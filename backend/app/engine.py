"""Wraps core.py. No Streamlit imports here. Check real signatures in core.py."""
import joblib
from app.config import MODEL_PATH
# from app import core

ART = None

def load_artifact():
    global ART
    ART = joblib.load(MODEL_PATH)  # only load artifacts from your own training pipeline
    return ART

def health_info():
    return {"status": "ok", "demo": ART.get("demo"), "versions": ART["card"].get("versions")}

def score_df(raw_df):
    # d = core.prepare(raw_df, ART["cfg"], ART["schema"])
    # d, F = core.build_features(d, ART["cfg"], ART["schema"])
    # return core.score(ART, d, F)
    raise NotImplementedError

def explain_site(raw_df, site_id):
    raise NotImplementedError
