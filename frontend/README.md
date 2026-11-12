# Mast Power Watchlist frontend

A small React/Vite client for the FastAPI service (Node.js 22.12 or newer). The browser only calls `/api/v1`; it does not load the model, parse training artifacts, or reproduce scoring logic. The top-level sections are Watchlist, Predict one site, and Model card.

## Development

```bash
npm install
npm run dev
```

Use `npm ci` when installing from the committed lockfile in CI or a clean checkout.

Start the backend separately from `../backend` (`uvicorn app.main:app --reload`) with `API_KEY` empty. Vite proxies `/api` and `/health` to `http://127.0.0.1:8000`. Open `http://localhost:5173`.

`VITE_API_URL` configures the API base URL; copy `.env.example` for local customization. Do not put an API key in a `VITE_` variable. The production Docker image serves the built app through nginx, which proxies `/api/` and `/health` to the API and injects `API_KEY` server-side. Run the full stack from the repository root with `cp backend/.env.example .env && docker compose up --build`, then open `http://localhost:8080`.

Real user authentication (login or SSO) must follow the organisation's platform pattern and is not implemented here. `API_KEY` only protects service routes; it does not identify individual users.

## Source layout

- `src/api/client.js`: HTTP calls and API error handling.
- `src/pages/`: watchlist, site detail, and model card screens.
- `src/pages/PredictSite.jsx`: single-site upload and artifact-default manual entry.
- `src/components/`: upload, risk badge, drivers, shares, unusual readings, trend table, and checklist.
- `src/App.jsx`: page state and data loading.
- `src/styles.css`: shared responsive styling.

Build with `npm run build`; output is written to `dist/`.
