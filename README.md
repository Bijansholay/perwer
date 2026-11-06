# Mast Power Early-Warning AI

A two-part application for daily telecom-site power-outage risk monitoring:

- **Backend:** FastAPI scoring service, shared model logic, persistence, and API docs. See [backend/README.md](backend/README.md) and [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).
- **Frontend:** React/Vite watchlist client. See [frontend/README.md](frontend/README.md).
- **System architecture:** [docs/architecture.md](docs/architecture.md).

The current model artifact is marked `demo: true` and was trained on invented data. The API and frontend display this status. Do not use its predictions for operational decisions until the real training artifact is installed.

## Start the API and database with Docker

From the repository root:

```bash
cp backend/.env.example .env
docker compose up --build
```

The API is available at <http://localhost:8000>; API docs are at <http://localhost:8000/docs>. PostgreSQL data persists in a Docker volume. Set a nonempty `API_KEY` in `.env` to require `X-API-Key` for the `/api/v1` routes.

Run the browser client separately with the commands in [frontend/README.md](frontend/README.md); its Vite dev server proxies API calls to the backend.

## Run services separately

For backend setup, SQLite development, migrations, API routes, and tests, follow [backend/README.md](backend/README.md).

For frontend development, run the backend first, then follow [frontend/README.md](frontend/README.md). Vite proxies API requests to the local backend.
