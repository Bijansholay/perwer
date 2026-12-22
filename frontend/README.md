# Mast Power Watchlist frontend

A small React/Vite client for the FastAPI service (Node.js 22.12 or newer). The browser only calls `/api/v1`; it does not load the model, parse training artifacts, or reproduce scoring logic. The public flow is Sign in, Sign up, password setup/reset, followed by Predictor, Watchlist, Model card, and admin screens for signed-in users. Each screen has a separate page component and responsibility:

- **Predictor** (`src/pages/Predictor.jsx`) is for one-site assessment. It accepts a file upload or manually entered daily readings, then shows the selected site's score and analytics.
- **Watchlist** (`src/pages/Watchlist.jsx`) is for multiple sites. It owns CSV/XLSX uploads, ranked scores, filters, and saved runs.
- **Site analytics** (`src/pages/SiteAnalytics.jsx`) renders an individual site's analytics when opened from either screen. It is a shared display component; the Predictor and Watchlist keep their input and workflow state separate.
- **Model card** (`src/pages/ModelCard.jsx`) shows model metadata and validation information.
- **Auth pages** (`src/pages/auth/`) call the approval, login, setup, and reset endpoints. The browser relies on the HttpOnly cookie and never stores a session token in JavaScript storage.
- **Admin** (`src/pages/admin/AdminDashboard.jsx`) reads and updates approval requests and account status through admin-only endpoints.

Predictor's manual-entry flow uses the stateless explanation endpoint. Its file-upload flow saves a scoring run and lets the user open a site's analytics. Watchlist owns multi-site upload, ranked results, and browsing saved runs.

All browser API requests use the same origin. Locally, Vite forwards `/api` and `/health` to the API. On Vercel, `vercel.json` rewrites those paths to the selected public API origin (Render or AWS ECS) without changing the browser URL. Mutating requests receive the `X-Requested-With: perwer` CSRF header from the central API client. A 401 from a protected route returns the app to Sign in. Admin navigation visibility uses `/auth/me`; the backend independently enforces authorization.

## Development

```bash
npm install
npm run dev
```

Use `npm ci` when installing from the committed lockfile in CI or a clean checkout.

For frontend development, start Redis and the backend separately from `../backend`, configure `DATABASE_URL`, `JWT_SECRET`, and `SUPER_ADMIN_EMAIL`, then run `uvicorn app.main:app --reload`. Vite proxies `/api` and `/health` to `http://127.0.0.1:8000`. Open `http://localhost:5173`.

`VITE_API_URL` configures the API base URL for local customization; leave it as `/api/v1` when using the Vercel proxy. Never put secrets in a `VITE_` variable. For Vercel, set the project root to `frontend`, build with `npm run build`, and use `dist` as the output directory. Point both API destinations in `vercel.json` to the public API hostname you are deploying to.

Set `JWT_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `FRONTEND_BASE_URL`, and `COOKIE_SECURE` in the deployment environment. For local HTTP, set `COOKIE_SECURE=false`; production HTTPS must use `COOKIE_SECURE=true`.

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
