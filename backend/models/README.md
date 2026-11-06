# Model artifacts

Place the trusted training-pipeline artifact at `mast_warning_model.joblib` or set `MODEL_PATH` to its location. The API loads it once during startup and reads configuration, schema, thresholds, metadata, and demo status from the artifact.

Joblib uses Python pickle serialization. Never load artifacts from user uploads or untrusted sources. Keep `core.py` at the backend root beside `app/`; the artifact's classes and serialized objects refer to the top-level module name `core`.
