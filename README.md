# Mast Power Early-Warning AI

A two-part application for daily telecom-site power-outage risk monitoring:

- **Backend:** FastAPI scoring service, shared model logic, persistence, and API docs. See [backend/README.md](backend/README.md) and [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).
- **Frontend:** React/Vite watchlist client. See [frontend/README.md](frontend/README.md).
- **System architecture:** [docs/architecture.md](docs/architecture.md).

The current model artifact is marked `demo: true` and was trained on invented data. The API and frontend display this status. Do not use its predictions for operational decisions until the real training artifact is installed.

## Run locally

The frontend runs with Vite, the API runs with Uvicorn, and Redis runs as a local service. On macOS, install and start Redis with `brew install redis` and `brew services start redis`.

In one terminal, prepare the backend:

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp -n .env.example .env
```

Edit `backend/.env`: set `DATABASE_URL` to the Supabase Session pooler URL, `JWT_SECRET` to a new value from `openssl rand -base64 48`, and `SUPER_ADMIN_EMAIL` to your email. For local HTTP, use `APP_ENV=development`, `COOKIE_SECURE=false`, and `EMAIL_PROVIDER=console`; configure Resend to test one-time email links. Keep `REDIS_URL=redis://localhost:6379/0`.

Then start the API:

```bash
alembic upgrade head
python -m app.create_admin
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal, start the frontend:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api` and `/health` to the API. Check <http://localhost:5173/health>; API docs are at <http://localhost:8000/docs>. Authentication works without the model artifact; scoring requires `backend/models/mast_warning_model.joblib`. The console email provider redacts one-time links, so use Resend to test email-based account setup.

GitHub Actions runs the backend test suite and frontend production build on every push and pull request.

## Run services separately

For backend setup, Supabase/SQLite configuration, migrations, API routes, tests, and Render or AWS ECS deployment, follow [backend/README.md](backend/README.md).

For frontend development, run the backend first, then follow [frontend/README.md](frontend/README.md). Vite proxies API requests to the local backend.
