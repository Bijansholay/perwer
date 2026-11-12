# Mast Power Watchlist frontend

A small React/Vite client for the FastAPI service (Node.js 22.12 or newer). The browser only calls `/api/v1`; it does not load the model, parse training artifacts, or reproduce scoring logic. The top-level sections are Watchlist, Predict one site, and Model card.

## Development

```bash
npm install
npm run dev
```

Use `npm ci` when installing from the committed lockfile in CI or a clean checkout.

Start the backend separately from `../backend` (`uvicorn app.main:app --reload`). Vite proxies `/api` and `/health` to `http://127.0.0.1:8000`. Open `http://localhost:5173`.

For a separate API host, set `VITE_API_URL` to its origin (for example, `http://localhost:8000`) before building. `VITE_API_BASE_URL` remains supported for deployments that already provide the full `/api/v1` URL. If the API requires a key, `VITE_API_KEY` sends it as `X-API-Key`; Vite variables are embedded in the public browser bundle, so use a backend proxy for private production keys.

## Source layout

- `src/api/client.js`: HTTP calls and API error handling.
- `src/pages/`: watchlist, site detail, and model card screens.
- `src/pages/PredictSite.jsx`: single-site upload and artifact-default manual entry.
- `src/components/`: upload, risk badge, drivers, shares, unusual readings, trend table, and checklist.
- `src/App.jsx`: page state and data loading.
- `src/styles.css`: shared responsive styling.

Build with `npm run build`; output is written to `dist/`.
