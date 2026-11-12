# Mast Power Early-Warning AI

A two-part application for daily telecom-site power-outage risk monitoring:

- **Backend:** FastAPI scoring service, shared model logic, persistence, and API docs. See [backend/README.md](backend/README.md) and [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).
- **Frontend:** React/Vite watchlist client. See [frontend/README.md](frontend/README.md).
- **System architecture:** [docs/architecture.md](docs/architecture.md).

The current model artifact is marked `demo: true` and was trained on invented data. The API and frontend display this status. Do not use its predictions for operational decisions until the real training artifact is installed.

## Start the API and database with Docker

From the repository root:

```bash
cp /path/to/trusted/mast_warning_model.joblib backend/models/mast_warning_model.joblib
cp backend/.env.example .env
docker compose up --build
```

Place the trusted model artifact at `backend/models/mast_warning_model.joblib` before starting; it is not included in the repository or Docker image.

Open the web app at <http://localhost:8080>. The API is available at <http://localhost:8000>; API docs are at <http://localhost:8000/docs>. PostgreSQL data persists in a Docker volume. If a nonempty `API_KEY` is set in `.env`, nginx injects it when proxying browser API requests; the key is not included in the browser bundle.

Real user authentication (login or SSO) must follow the organisation's platform pattern and is not implemented here. `API_KEY` is a service-to-service guard, not user authentication.

For local frontend development, run the Vite client separately using [frontend/README.md](frontend/README.md). Keep `API_KEY` empty for direct Vite-to-API development.

GitHub Actions runs the backend test suite and frontend production build on every push and pull request.

## Run services separately

For backend setup, SQLite development, migrations, API routes, and tests, follow [backend/README.md](backend/README.md).

For frontend development, run the backend first, then follow [frontend/README.md](frontend/README.md). Vite proxies API requests to the local backend.
