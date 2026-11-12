# Backend architecture

## Package map

```text
backend/
├── core.py                  Shared, tested feature and scoring implementation (keep at this level)
├── models/                  Trusted model artifacts
├── app/
│   ├── main.py               FastAPI app, startup, middleware, exception handlers, router mounting
│   ├── config.py             Environment-backed settings
│   ├── engine.py             One-time artifact loading and score adapter around core.py
│   ├── validation.py         CSV/XLSX/JSON parsing, date checks, expected-column warnings
│   ├── explanations.py       Maps core.explain output to the public site-detail contract
│   ├── serializers.py        NumPy/pandas/date to JSON conversion
│   ├── schemas.py            Pydantic score and explanation response contracts
│   ├── db.py                 SQLAlchemy engine, sessions, retention helper
│   ├── models_db.py          Run and site-result ORM models
│   └── routers/              HTTP endpoints grouped by responsibility
├── alembic/                  Database migration environment and revisions
└── tests/                    Validation, serialization, API, and shared-core tests
```

`core.py` is a compatibility boundary. The joblib artifact refers to classes in a module named `core`, so this file stays at the backend root and its scoring implementation is not copied into `app/`.

Input validation adds warnings for sites with fewer than the artifact's minimum history and for sites below the 14-day recommended history. These warnings do not filter sites or alter scoring.

## Request flow

```mermaid
flowchart LR
    Client --> Main[main.py: request id, CORS, auth, error handling]
    Main --> Router[router]
    Router --> Validation[validation.py: parse and validate input]
    Validation --> Engine[engine.py: one loaded artifact]
    Engine --> Core[core.py: score / explain]
    Core --> Serializer[serializers.py / explanations.py]
    Serializer --> DB[(SQLAlchemy: runs + site_results)]
    Serializer --> Client
```

### Endpoint ownership

| Module | Routes |
| --- | --- |
| `routers/health.py` | `GET /health` (no API key) |
| `routers/meta.py` | `GET /api/v1/meta`, `GET /api/v1/manual-form`, `GET /api/v1/template` |
| `routers/model.py` | `GET /api/v1/model/card` |
| `routers/score.py` | Score upload, stateless explanation |
| `routers/runs.py` | Run list, run detail, persisted site detail |

`main.py` applies the optional API-key dependency to every `/api/v1` router. The score handler is synchronous so FastAPI runs CPU-heavy model scoring in its thread pool. Parsing is an async dependency because multipart and JSON request bodies are asynchronous to read.

## Persistence boundary

`POST /score` builds the response and eagerly calls `core.explain` for every site before committing one `Run` plus its `SiteResult` rows. The detail endpoint only reads the stored explanation; it never needs the original file. Raw input is discarded unless `STORE_UPLOADS=true`, in which case only the uploaded file bytes are written below `storage/uploads/{run_id}/`.

The lifespan attempts retention cleanup once at startup and logs failures without preventing the API from starting. `python -m app.cleanup` runs the same cleanup as a standalone scheduled command.

The persisted site-detail route captures the remainder of the URL as the site ID, allowing slash-containing IDs when clients percent-encode them.

Run summary date bounds are derived from the scored site's `As of` values, so they describe the watchlist snapshot rather than the full input history window.

Alembic owns schema changes. Apply revisions with `alembic upgrade head`; the API deliberately does not create tables on startup. SQLite enables foreign keys explicitly, and PostgreSQL URLs use psycopg 3.

## Extending the API

1. Add or update request/response contracts in `schemas.py` when a public field changes.
2. Put parsing and validation rules in `validation.py`; keep model-specific column names sourced from artifact `cfg` and `schema`.
3. Call shared behavior through `engine.py` and `core.py`; do not reimplement feature engineering in a router.
4. Convert pandas/NumPy values through `serializers.py` or the explanation builder before returning or persisting JSON.
5. Add schema changes as Alembic revisions and cover endpoint behavior with tests using the temporary SQLite fixture.

Public field names are part of the API contract. Update frontend consumers and tests together when a contract change is approved.
