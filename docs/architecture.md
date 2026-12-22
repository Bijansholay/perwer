# System architecture

The repository is a monorepo with a React/Vite browser client and a FastAPI service. The browser only uses the REST API; model loading, feature engineering, scoring, and persistence remain in the backend.

```text
frontend (React/Vite)
  Predictor (one-site upload or manual entry) + Watchlist (multi-site upload) + Model card
        │ HTTP /api/v1 (Vite locally, Vercel rewrites in production)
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

Vercel serves the production frontend and rewrites same-origin API requests to the selected public FastAPI service (Render or AWS ECS on Fargate). Locally, Vite proxies requests to Uvicorn. Authentication uses an HttpOnly, SameSite=Strict cookie; the browser never reads the signed session token. Mutating requests include the CSRF header. Redis backs rate limits and Resend delivers account email links.

Approved sign-ups receive the `user` role. `SUPER_ADMIN_EMAIL` identifies the sole primary super admin, seeded by `python -m app.create_admin`. The super admin can create regular admins through the protected admin API/UI; regular admins cannot create or manage admin accounts. Admin MFA is deferred. Rejected email addresses stay attached to their rejected account and cannot submit another request. Change this policy before launch if rejected applicants should be allowed to reapply.

Expired run records are pruned at API startup and can also be pruned with the backend cleanup command on a daily schedule.

Keep `backend/core.py` at the backend root. The joblib artifact contains Python objects that reference the module name `core`; moving it breaks unpickling. Only load model artifacts from the trusted training pipeline.

## Repository map

- `backend/app/routers/`: health, metadata/template, model card, score, and saved-run endpoints.
- `backend/app/validation.py`: safe CSV/XLSX/JSON parsing and artifact-configured checks.
- `backend/app/engine.py`, `backend/app/explanations.py`: adapters around `core.score` and `core.explain`.
- `backend/app/models_db.py`, `backend/alembic/`: database mapping and schema history.
- `backend/app/auth/`: approval lifecycle, sessions, CSRF, rate limits, email, and audit helpers.
- `backend/app/auth/admin_router.py`: admin approval and user-management API.
- `backend/app/create_admin.py`: trusted CLI bootstrap for the first administrator.
- `backend/tests/`: API, validation, and serialization tests.
- `frontend/src/api/`: HTTP client.
- `frontend/src/pages/Predictor.jsx`: one-site upload or manual entry and score workflow.
- `frontend/src/pages/Watchlist.jsx`: multi-site upload, ranked results, filters, and saved runs.
- `frontend/src/pages/SiteAnalytics.jsx`: shared site analytics display opened from either screen.
- `frontend/src/pages/ModelCard.jsx`: model information screen.
- `frontend/src/components/`: reusable UI pieces.

Predictor and Watchlist are separate workflows. Predictor accepts one-site uploads or manual readings; its manual path uses stateless scoring, while its upload path saves a run. Watchlist owns multi-site uploads, ranked results, and saved-run browsing. Both can display site analytics through `SiteAnalytics.jsx`, which is presentation-only and does not own either screen's input or navigation state.

Detailed backend request flow and extension guidance live in [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md). Setup and API usage live in each project's README.
