# Model artifacts

Copy the trusted training-pipeline artifact into this directory as `mast_warning_model.joblib` before starting the API. For example, from the repository root:

```bash
cp /path/to/trusted/mast_warning_model.joblib backend/models/mast_warning_model.joblib
```

The artifact is intentionally excluded from Git. You can set `MODEL_PATH` to another artifact path. The API loads it once during startup and reads configuration, schema, thresholds, metadata, and demo status from the artifact. Authentication can start without it; scoring and model metadata remain unavailable until a valid artifact is installed.

Joblib uses Python pickle serialization. Never load artifacts from user uploads or untrusted sources. Keep `core.py` at the backend root beside `app/`; the artifact's classes and serialized objects refer to the top-level module name `core`.
