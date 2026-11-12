# Mast Power Early-Warning API

FastAPI wrapper around the client's shared `core.py` scoring logic. It accepts daily telecom-site records, scores each site's next-day outage risk, returns explanations, and persists runs and site details for frontend watchlists.

For the module map and request lifecycle, see [ARCHITECTURE.md](ARCHITECTURE.md).

The model artifact currently has `demo: true` and was trained on invented data. The API exposes that flag in health, metadata, model-card, score, and explanation responses. Treat scores as demonstration output until a production-trained artifact replaces it.

## Requirements

- Python 3.12
- PostgreSQL for deployed use, or SQLite for local development
- Docker and Docker Compose for the container workflow

Model-sensitive dependencies are pinned to the artifact's required versions in `requirements.txt`. CatBoost is an optional extra in `requirements-catboost.txt`; install it only if the selected artifact requires it. Only load artifacts from the trusted training pipeline. Joblib artifacts are Python pickles.

Copy the trusted artifact to `models/mast_warning_model.joblib` before starting the API. The API exits with a clear error when the configured artifact is missing; the artifact is not committed or copied into the Docker image.

On macOS, a native LightGBM install may need the OpenMP runtime: install it with `brew install libomp`. The Docker image installs Linux `libgomp1` instead.

## Run locally with SQLite

Run these commands from this directory:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

The local API expects `backend/models/mast_warning_model.joblib` unless `MODEL_PATH` is set to another available artifact.

For local tests and test-client tooling, also install `pip install -r requirements-dev.txt`. The Docker image installs only production dependencies.

The API listens at `http://127.0.0.1:8000`. Interactive OpenAPI docs are at `/docs`. Local SQLite data is stored in `mast_warning.db`.

To use another database or model file, set `DATABASE_URL` or `MODEL_PATH` in `.env`. PostgreSQL URLs using either `postgresql://` or `postgres://` are automatically routed through psycopg 3. Run `alembic upgrade head` after changing the database URL.

## Run with Docker Compose and PostgreSQL

Run the monorepo Compose stack from the repository root:

```bash
cp backend/.env.example .env
cp /path/to/trusted/mast_warning_model.joblib backend/models/mast_warning_model.joblib
docker compose up --build
```

Compose starts PostgreSQL, waits for its health check, applies migrations, and starts the API on port 8000 plus the nginx frontend on port 8080. Browser API traffic passes through nginx, which adds `API_KEY` on the server side when configured. Persistent database data is held in the `postgres_data` volume. Optional uploaded files use the `uploads` volume.

Stop the services from the repository root with:

```bash
docker compose down
```

The Compose credentials in `.env.example` are for local development. Change them for shared environments. Keep `API_KEY` empty during local Vite development; the key is never sent from browser code. In deployments, the API key is a service guard only. Real user authentication (login or SSO) must follow the organisation's platform pattern and is not implemented here.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MODEL_PATH` | `models/mast_warning_model.joblib` | Trusted model artifact path |
| `DATABASE_URL` | `sqlite:///./mast_warning.db` | SQLAlchemy database URL |
| `API_KEY` | empty | If set, require `X-API-Key` on all `/api/v1` endpoints |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed browser origins |
| `MAX_UPLOAD_MB` | `25` | Maximum upload or JSON request size |
| `STORE_UPLOADS` | `false` | Save uploaded source files under `storage/uploads/{run_id}/` after scoring |
| `RETENTION_DAYS` | `90` | Retention window used by the manual `cleanup_old_runs()` helper |

Raw uploaded files are not stored by default. JSON requests are never written as upload files. The artifact is loaded once at startup. `/health` reports package-version differences from the model card as warnings; mismatches do not stop startup.

## API

All application routes are under `/api/v1`, except `/health`. Responses use snake_case keys, ISO dates, and JSON-safe numbers. Missing or non-finite numeric values serialize as `null`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Artifact readiness, demo flag, artifact versions, and version warnings |
| `GET` | `/api/v1/meta` | Risk-level colors/actions, checklists, horizon, limits, and demo flag |
| `GET` | `/api/v1/manual-form` | Artifact-derived manual-entry columns, topologies, defaults, and date format |
| `GET` | `/api/v1/model/card` | Model card with importance pairs represented as `{signal, effect}` objects |
| `GET` | `/api/v1/template` | Download a CSV with artifact-derived columns and one sample row |
| `POST` | `/api/v1/score` | Score multipart CSV/XLSX or JSON rows, persist a run and every site explanation |
| `POST` | `/api/v1/score/explain` | Score supplied input and return one requested site's explanation without saving a run |
| `GET` | `/api/v1/runs` | List saved runs, newest first; accepts `page` and `page_size` |
| `GET` | `/api/v1/runs/{run_id}` | Run summary and saved site watchlist |
| `GET` | `/api/v1/runs/{run_id}/sites/{site_id}` | Full saved explanation for one site |

Site IDs containing reserved URL characters, including `/`, are supported by the site-detail route. URL-encode the site ID when constructing the request URL.

### Score input

For a file upload, send multipart form data with a `file` field. Only `.csv` and `.xlsx` are accepted. For JSON, send:

```json
{
  "rows": [
    {"IHS Site ID": "SITE-001", "Day": "06/06/2026", "SiteDown H": 0}
  ]
}
```

The real site and day column names come from the artifact configuration. Dates use the artifact's day-first format. Keep column names case-sensitive and matching the training data; leading/trailing whitespace is stripped. Missing model feature columns produce warnings. A request still requires at least one site to meet `min_history_days`; sites below that threshold and below the 14-day recommended history receive top-level warnings, but are not excluded from scoring.

Multipart example:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/score \
  -F 'file=@tests/data/demo_data.csv'
```

JSON example:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/score \
  -H 'Content-Type: application/json' \
  --data '{"rows":[{"IHS Site ID":"SITE-001","Day":"06/06/2026","SiteDown H":0}]}'
```

If `API_KEY` is configured, add `-H 'X-API-Key: your-key'` to every `/api/v1` request. `/health` remains unauthenticated.

The stateless explanation endpoint accepts `site_id` in the multipart form, as a JSON field beside `rows`, or as a query parameter. Example:

```bash
curl -X POST 'http://127.0.0.1:8000/api/v1/score/explain?site_id=DEMO-20' \
  -F 'file=@tests/data/demo_data.csv'
```

The stateless explanation response includes a `warnings` list from input validation. The `/api/v1/manual-form` endpoint exposes manual-entry columns and defaults derived from the loaded artifact; it does not create a saved run.

### Errors

Errors have this shape:

```json
{"error":{"code":"BAD_DATES","message":"The Day column contains values that could not be parsed as day-first dates.","details":{"reason":"..."}}}
```

Validation codes include `FILE_TOO_LARGE`, `UNSUPPORTED_FILE`, `UNREADABLE_FILE`, `MISSING_COLUMNS`, `BAD_DATES`, `FUTURE_DATES`, `NO_SCORABLE_SITES`, `RUN_NOT_FOUND`, `SITE_NOT_FOUND`, and `UNAUTHORIZED`. Missing-column errors name the required columns in `message` and expose them in both `details.missing` and `details.missing_columns`; date parsing errors include the reason in `details.reason`. Unexpected server errors return `INTERNAL_ERROR`; the traceback is logged without returning internal details to the caller.

## Database and retention

Apply schema changes with Alembic:

```bash
alembic upgrade head
```

Each score run stores summary counts and warnings. Each site result stores the watchlist fields plus its full explanation JSON. Raw input rows are not stored. The schema includes UUID-string IDs, a unique `(run_id, site_id)` constraint, foreign-key cascade deletion, and indexes for run creation time and site lookups.

The run summary's `as_of_min` and `as_of_max` are calculated from the scored sites' latest observed dates, matching the `as_of` values returned for each site.

The API deletes expired runs once during startup. Run the cleanup command manually or from a daily scheduler to apply `RETENTION_DAYS` without restarting the service:

```bash
python -m app.cleanup
```

Example daily cron entry (adjust the checkout path and virtual environment):

```cron
0 2 * * * cd /path/to/perwer/backend && /path/to/perwer/backend/.venv/bin/python -m app.cleanup
```

## Tests

Run the suite from this directory after installing `requirements-dev.txt`:

```bash
pytest -q
```

It covers serialization, date/column validation, upload errors, score output, deterministic repeated scores, template output, API-key behavior, and saved run/site detail retrieval. Tests use a temporary SQLite database and the supplied `tests/data/demo_data.csv`.
