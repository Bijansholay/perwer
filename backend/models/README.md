# Model artifacts

Copy the trusted training-pipeline artifact into this directory as `mast_warning_model.joblib` before starting the API. For example, from the repository root:

```bash
cp /path/to/trusted/mast_warning_model.joblib backend/models/mast_warning_model.joblib
```

The directory is mounted read-only into the API container and the artifact is intentionally excluded from Git and the API image. You can set `MODEL_PATH` to another mounted artifact path. The API loads it once during startup and reads configuration, schema, thresholds, metadata, and demo status from the artifact. If the configured artifact is missing or cannot be loaded, startup fails with an explicit error.

Joblib uses Python pickle serialization. Never load artifacts from user uploads or untrusted sources. Keep `core.py` at the backend root beside `app/`; the artifact's classes and serialized objects refer to the top-level module name `core`.
