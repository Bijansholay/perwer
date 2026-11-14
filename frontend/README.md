# Mast Power Watchlist frontend

A small React/Vite client for the FastAPI service (Node.js 22.12 or newer). The browser only calls `/api/v1`; it does not load the model, parse training artifacts, or reproduce scoring logic. The top-level sections are Predictor, Watchlist, and Model card. Each screen has a separate page component and responsibility:

- **Predictor** (`src/pages/Predictor.jsx`) is for one-site assessment. It accepts a file upload or manually entered daily readings, then shows the selected site's score and analytics.
- **Watchlist** (`src/pages/Watchlist.jsx`) is for multiple sites. It owns CSV/XLSX uploads, ranked scores, filters, and saved runs.
- **Site analytics** (`src/pages/SiteAnalytics.jsx`) renders an individual site's analytics when opened from either screen. It is a shared display component; the Predictor and Watchlist keep their input and workflow state separate.
- **Model card** (`src/pages/ModelCard.jsx`) shows model metadata and validation information.

Predictor's manual-entry flow uses the stateless explanation endpoint. Its file-upload flow saves a scoring run and lets the user open a site's analytics. Watchlist owns multi-site upload, ranked results, and browsing saved runs.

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
- `src/pages/Predictor.jsx`: one-site file upload or manual entry and score workflow.
- `src/pages/Watchlist.jsx`: multi-site upload, ranked results, filters, and saved-run workflow.
- `src/pages/SiteAnalytics.jsx`: shared site score and analytics display.
- `src/pages/ModelCard.jsx`: model information screen.
- `src/components/`: upload, risk badge, drivers, shares, unusual readings, trend table, and checklist.
- `src/App.jsx`: page state and data loading.
- `src/styles.css`: shared responsive styling.

Build with `npm run build`; output is written to `dist/`.
