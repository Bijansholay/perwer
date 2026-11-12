# System architecture

The repository is a monorepo with a React/Vite browser client and a FastAPI service. The browser only uses the REST API; model loading, feature engineering, scoring, and persistence remain in the backend.

```text
frontend (React/Vite)
  upload + watchlist + single-site prediction + model card
        │ HTTP /api/v1 via nginx in Compose
        ▼
backend/app (FastAPI)
  request checks → artifact engine → serializers / explanations
        │                    │                    │
        │                    ▼                    └────→ SQLite / PostgreSQL
        │              backend/core.py
        │                    │
        └────────────────────┴── uses ────────────────→ trusted model artifact
                                              backend/models/mast_warning_model.joblib
```

In the Compose deployment, nginx serves the frontend and injects the optional API key while proxying API requests. The browser bundle contains no API key. Real user login or SSO follows the organisation's platform and is outside this application.

Expired run records are pruned at API startup and can also be pruned with the backend cleanup command on a daily schedule.

Keep `backend/core.py` at the backend root. The joblib artifact contains Python objects that reference the module name `core`; moving it breaks unpickling. Only load model artifacts from the trusted training pipeline.

## Repository map

- `backend/app/routers/`: health, metadata/template, model card, score, and saved-run endpoints.
- `backend/app/validation.py`: safe CSV/XLSX/JSON parsing and artifact-configured checks.
- `backend/app/engine.py`, `backend/app/explanations.py`: adapters around `core.score` and `core.explain`.
- `backend/app/models_db.py`, `backend/alembic/`: database mapping and schema history.
- `backend/tests/`: API, validation, and serialization tests.
- `frontend/src/api/`: HTTP client.
- `frontend/src/pages/`: watchlist, site detail, and model card.
- `frontend/src/components/`: reusable UI pieces.

Detailed backend request flow and extension guidance live in [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md). Setup and API usage live in each project's README.
