# Mast Power Early-Warning API

FastAPI wrapper around the client's shared `core.py` scoring logic. It accepts daily telecom-site records, scores each site's next-day outage risk, returns explanations, and persists runs and site details for frontend watchlists.

For the module map and request lifecycle, see [ARCHITECTURE.md](ARCHITECTURE.md).

The model artifact currently has `demo: true` and was trained on invented data. The API exposes that flag in health, metadata, model-card, score, and explanation responses. Treat scores as demonstration output until a production-trained artifact replaces it.

## Requirements

- Python 3.12
- PostgreSQL for deployed use, or SQLite for local development
- Redis for rate limiting (auth routes fail closed if Redis is unavailable)

Model-sensitive dependencies are pinned to the artifact's required versions in `requirements.txt`. CatBoost is an optional extra in `requirements-catboost.txt`; install it only if the selected artifact requires it. Only load artifacts from the trusted training pipeline. Joblib artifacts are Python pickles.

Copy the trusted artifact to `models/mast_warning_model.joblib` before scoring. The API can start its authentication routes without the model, but scoring and model metadata remain unavailable until the artifact is installed. The artifact is intentionally excluded from Git.

On macOS, a native LightGBM install may need the OpenMP runtime: install it with `brew install libomp`.

## Run locally with SQLite

Run these commands from this directory:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
cp -n .env.example .env
# Set DATABASE_URL=sqlite:///./mast_warning.db plus JWT_SECRET and SUPER_ADMIN_EMAIL.
alembic upgrade head
python -m app.create_admin
uvicorn app.main:app --reload
```

Generate `JWT_SECRET` with `openssl rand -base64 48`. Set `SUPER_ADMIN_EMAIL` before running the seed command and make sure Redis is running at `REDIS_URL` (default `redis://localhost:6379/0`). For local development without email delivery, set `EMAIL_PROVIDER=console`; to test Resend, set `RESEND_API_KEY` and a verified `MAIL_FROM`. The local API expects `backend/models/mast_warning_model.joblib` for scoring; auth can start without it.

For local tests and test-client tooling, also install `pip install -r requirements-dev.txt`.

The API listens at `http://127.0.0.1:8000`. Interactive OpenAPI docs are at `/docs`. Local SQLite data is stored in `mast_warning.db`. Set a valid `RESEND_API_KEY` and verified `MAIL_FROM` in `.env` to receive setup and password links. On macOS, install/start Redis with `brew install redis` and `brew services start redis`.

To use another database or model file, set `DATABASE_URL` or `MODEL_PATH` in `.env`. PostgreSQL URLs using either `postgresql://` or `postgres://` are automatically routed through psycopg 3. Run `alembic upgrade head` after changing the database URL.

The `.env.example` contains blank secret fields. Fill them before starting the API; there are no fallback JWT, database, or email sender credentials. For Render, use Supabase's Session pooler connection string and set a Redis-compatible `REDIS_URL` in Render's Environment settings.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MODEL_PATH` | `models/mast_warning_model.joblib` | Trusted model artifact path |
| `DATABASE_URL` | set explicitly | SQLAlchemy URL: local SQLite, or the Supabase PostgreSQL URL for local/production use |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed browser origins |
| `MAX_UPLOAD_MB` | `25` | Maximum upload or JSON request size |
| `STORE_UPLOADS` | `false` | Save uploaded source files under `storage/uploads/{run_id}/` after scoring |
| `RETENTION_DAYS` | `90` | Retention window used by the manual `cleanup_old_runs()` helper |
| `APP_ENV` | `development` | Use `production` to enforce production cookie and signing-key settings |
| `JWT_SECRET` | required | HS256 signing key, minimum 32 random bytes |
| `JWT_KID` / `JWT_KEYRING` | `primary` / `{}` | Current key id and JSON map of previous key ids to secrets for rotation |
| `SESSION_DAYS` | `3` | Fixed JWT cookie lifetime; startup rejects values other than 3 |
| `COOKIE_SECURE` | `false` | Secure cookie flag; must be true in production |
| `FRONTEND_BASE_URL` | `http://localhost:5173` | Trusted base used to generate one-time email links |
| `ALLOWED_ORIGINS` | local web/Vite origins | Origins allowed by the CSRF check |
| `SUPER_ADMIN_EMAIL` | required | Email identity allowed to hold the primary super-admin role |
| `REDIS_URL` | `redis://localhost:6379/0` | Auth and API rate-limit store |
| `TRUSTED_PROXY_IPS` | loopback | Exact IPs/CIDRs allowed to provide the forwarded client address |
| `EMAIL_PROVIDER` | `console` | `resend` for delivery through Resend; `console` is for local development |
| `RESEND_API_KEY` / `MAIL_FROM` | required when using Resend | Resend API key and verified sender identity |
| `SETUP_TOKEN_HOURS` / `RESET_TOKEN_HOURS` | `48` / `1` | One-time setup and password-reset link lifetimes |

## Deploy on Render

Use Render for the API and Vercel for the frontend. Vercel's external rewrite needs a publicly reachable Render URL; it cannot route to Render's private-network hostname. The API still authenticates all protected endpoints and applies application rate limits.

1. Create a Render **Web Service** for the API from this repository. Set root directory `backend`, select Python runtime, build command `pip install -r requirements.txt`, and start command `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set health check path `/health`, add the production variables from the repository root's `render.env.example` in Render's Environment settings, and copy the service's public `https://...onrender.com` URL. See [Render's FastAPI deploy guide](https://render.com/docs/deploy-fastapi).
2. Create a Render **Key Value** Redis instance in the same region and use its internal URL as `REDIS_URL` on the API.
3. In the Render API environment, set `FRONTEND_BASE_URL`, `ALLOWED_ORIGINS`, and `CORS_ORIGINS` to the exact Vercel origin (for example `https://your-app.vercel.app` or your custom domain). Set `APP_ENV=production` and `COOKIE_SECURE=true`.
4. In Vercel, set the project root directory to `frontend`; use `npm run build` and output directory `dist`. Replace `replace-with-your-render-api.onrender.com` in `frontend/vercel.json` with the Render service hostname, then deploy. The Vercel rewrite keeps the browser URL on the Vercel origin while forwarding `/api` and `/health` to Render, so the app's `SameSite=Strict` HttpOnly cookie remains same-origin.
5. Create the super admin once by running `python -m app.create_admin` from Render Shell, if available. Set `SUPER_ADMIN_PASSWORD` temporarily in the Render environment first; the command reads it and stores only its Argon2 hash. If Shell is unavailable, run the command from a trusted terminal configured with the production `DATABASE_URL` and `SUPER_ADMIN_EMAIL`, and set `SUPER_ADMIN_PASSWORD` there. Remove the password variable immediately after seeding. If the variable is unset or empty, the command securely prompts for the password instead.

Render web services must bind to `PORT` (default 10000). Render Key Value provides an internal Redis URL for services in the same region. See [Render web services](https://render.com/docs/web-services), [private networking](https://render.com/docs/private-network), and [Key Value](https://render.com/docs/key-value). Vercel's external rewrites act as a reverse proxy; see [Vercel rewrites](https://vercel.com/docs/routing/rewrites).

For Supabase, copy the Session pooler URL from the project's **Connect** dialog into `DATABASE_URL`. Render is listed as IPv4-only by Supabase, so use the shared pooler's IPv4-compatible session mode; this API is a persistent backend, not a serverless function. Copy the entire connection URL and percent-encode any reserved characters in the database password. Supabase documents the [IPv4 compatibility options](https://supabase.com/docs/guides/platform/ipv4-address) and [Postgres connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres).

## Deploy on AWS ECS with Fargate

The backend Dockerfile is ready for ECS on Fargate: it uses Python 3.12, installs LightGBM's OpenMP runtime, runs as a non-root user, and listens on `PORT` (default `8080`). This keeps the current Render deployment available while adding AWS as another backend option. Fargate is available in Africa (Cape Town, `af-south-1`); AWS App Runner is not currently listed for that region, so ECS is the AWS option here when regional proximity matters. [Fargate regions](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate-Regions.html), [App Runner regions](https://docs.aws.amazon.com/general/latest/gr/apprunner.html)

### First deployment

1. In AWS, enable billing, opt in to `af-south-1` if needed, and create an Amazon ECR private repository named `perwer-api`. Use the same AWS region for ECR, ECS, and Secrets Manager. ECR stores the private Docker image. [ECR image guide](https://docs.aws.amazon.com/AmazonECR/latest/userguide/docker-push-ecr-image.html)
2. Keep the Git-ignored model artifact out of Git. Build from the local checkout that contains `backend/models/mast_warning_model.joblib`, then push it to ECR:

   ```bash
   aws ecr get-login-password --region af-south-1 | docker login --username AWS --password-stdin YOUR_ACCOUNT_ID.dkr.ecr.af-south-1.amazonaws.com
   docker build -t perwer-api:initial backend
   docker tag perwer-api:initial YOUR_ACCOUNT_ID.dkr.ecr.af-south-1.amazonaws.com/perwer-api:initial
   docker push YOUR_ACCOUNT_ID.dkr.ecr.af-south-1.amazonaws.com/perwer-api:initial
   ```

   The build context includes the local model file; `backend/.dockerignore` excludes credentials and local development files. Keep the ECR repository private.
3. In AWS Secrets Manager, create secrets for `DATABASE_URL`, `JWT_SECRET`, `REDIS_URL`, and `RESEND_API_KEY`. `DATABASE_URL` must point to PostgreSQL and `REDIS_URL` must be a writable Redis connection URL. Existing Neon/Supabase and Upstash services can remain in use if reachable from AWS.
4. In IAM, create the ECS task execution role and allow it to pull from ECR, write logs to CloudWatch, and read these secrets from Secrets Manager. Create a separate task role for application permissions; it can remain empty if the application does not call AWS APIs. [ECS IAM roles](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs-iam-role-overview.html)
5. In ECS, create a cluster and a Fargate task definition using the image in ECR. Set Linux/x86_64, container port `8080`, and environment variable `PORT=8080`. Add the production settings below and reference the four Secrets Manager secrets as container secrets:

   | Variable | Production value |
   | --- | --- |
   | `APP_ENV` | `production` |
   | `COOKIE_SECURE` | `true` |
   | `JWT_KID` | `primary` |
   | `JWT_KEYRING` | `{}` |
   | `SESSION_DAYS` | `3` |
   | `SUPER_ADMIN_EMAIL` | The primary administrator's email |
   | `EMAIL_PROVIDER` | `resend` |
   | `MAIL_FROM` | A sender address on the verified Resend domain |
   | `FRONTEND_BASE_URL` | The production Vercel origin, including `https://` |
   | `ALLOWED_ORIGINS` | Exact production Vercel origin(s), comma-separated |
   | `CORS_ORIGINS` | Exact production Vercel origin(s), comma-separated |
   | `MODEL_PATH` | `models/mast_warning_model.joblib` |

6. Create an internet-facing Application Load Balancer and an ECS Fargate service. Route HTTPS traffic to container port `8080`, configure the target group health check path as `/health`, and use an ACM certificate for a custom API hostname if you have one. The service must be publicly reachable for Vercel's rewrite, while protected API endpoints remain behind the app's session authentication. Fargate services use ALB/NLB target groups with target type `ip`. [Fargate networking](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-task-networking.html)
7. Run migrations as a one-off ECS task using the same task definition and environment/secrets, overriding the container command to `alembic upgrade head`. Confirm it succeeds before sending traffic to a release. ECS supports standalone tasks for one-time jobs. [ECS standalone tasks](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/standalone-tasks.html)
8. Update both API destinations in `frontend/vercel.json` to the ALB/custom API hostname, then deploy the Vercel frontend. Keep the browser API base as `/api/v1`; the same-origin rewrite preserves the session-cookie flow. To switch back to Render, restore the previous Render hostname.
9. Seed the super admin once using a trusted ECS one-off task configured with the production database and `SUPER_ADMIN_EMAIL`, with command `python -m app.create_admin`. The command prompts for the password. Do not pass it as a command-line argument.

Check the API's `/health` endpoint after deployment; it should report `artifact_loaded: true`. Review ECS, ALB, ECR, CloudWatch, Secrets Manager, data transfer, and database costs after launch; AWS usage is billed by service, so configure AWS Budgets and alerts before production traffic.

### CI/CD

The existing GitHub Actions workflow in `.github/workflows/ci.yml` runs backend tests and builds the frontend; it does not deploy the API. For AWS deployments, add a GitHub Actions deployment workflow that builds and pushes a new ECR image, runs the migration task, then updates the ECS service and waits for it to become healthy. Authenticate GitHub Actions to AWS with OIDC and a narrowly scoped IAM role instead of storing long-lived AWS access keys. [AWS GitHub OIDC guidance](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html)

The model artifact is excluded from Git, so automated builds must fetch it from a private S3 bucket into `backend/models/` before `docker build`; grant the CI role read-only access to that object. The ECS task execution role separately reads runtime secrets. Keep both roles scoped to only the resources they need. If you want, the AWS deployment workflow and task-definition template can be added after the AWS account ID, region, ECR repository, ECS cluster, and service names are known.

This backend connects to Supabase Postgres through SQLAlchemy, so it needs `DATABASE_URL`; it does not need a Supabase anon key or `service_role` key.

Migration `0003_enable_rls` enables row-level security on the application tables without adding client policies. This intentionally denies table access through Supabase's Data API; all browser access must go through the authenticated FastAPI API. Supabase's `postgres` database owner bypasses RLS, so the backend still depends on its authentication and run-ownership checks. Keep `DATABASE_URL` server-side and never put it in a `VITE_` frontend variable. Supabase documents that enabled RLS with no matching policies denies Data API row access, while the table owner can still access rows in the SQL editor: [RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security), [tables guide](https://supabase.com/docs/guides/database/tables).

The trusted model artifact is Git-ignored. Keep a local copy for manual image builds or use a secured artifact-delivery pipeline; do not commit the model to Git.

Raw uploaded files are not stored by default. JSON requests are never written as upload files. The artifact is loaded once at startup. `/health` reports package-version differences from the model card as warnings; mismatches do not stop startup.

## API

Approved sign-ups receive the `user` role. `SUPER_ADMIN_EMAIL` is seeded with `python -m app.create_admin`; that account can create admins through `POST /api/v1/admin/admins` or the Admin Panel. Regular admins cannot create or manage other admin accounts. Admin MFA is deferred. Rejected email addresses stay attached to their rejected account and cannot submit another request unless an administrator changes the account record.

All application routes are under `/api/v1`, except `/health`. Responses use snake_case keys, ISO dates, and JSON-safe numbers. Missing or non-finite numeric values serialize as `null`. Authenticated routes use a signed HttpOnly cookie; every state-changing browser request also requires `X-Requested-With: perwer` and a permitted Origin.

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
| `POST` | `/api/v1/auth/signup-request` | Submit an email for admin approval; always returns the same 202 message |
| `POST` | `/api/v1/auth/login` | Verify active credentials and set the 3-day session cookie |
| `POST` / `GET` | `/api/v1/auth/logout`, `/api/v1/auth/me` | Clear session / inspect current account and expiry |
| `POST` | `/api/v1/auth/set-password`, `/forgot-password`, `/reset-password`, `/change-password` | Activate an approved account or manage its password |
| `POST` | `/api/v1/admin/admins` | Super-admin only; create an admin and send a one-time password setup link |
| `GET` | `/api/v1/admin/signup-requests` | Admin-only paged request list, filtered by status |
| `POST` | `/api/v1/admin/signup-requests/{id}/approve`, `/reject` | Admin-only approval/rejection and email delivery |
| `GET` | `/api/v1/admin/users` | Admin-only account list |
| `POST` | `/api/v1/admin/users/{id}/disable`, `/enable`, `/force-logout` | Admin-only account state/session actions |

The configured super admin is created with `python -m app.create_admin`; there is no public admin registration route. The super admin creates regular admins through the admin endpoint/UI. Setup and reset tokens are random, single-use, stored only as SHA-256 hashes, and sent by Resend. Runs created by a signed-in user are scoped to that account; admins can see all runs. Legacy runs without an owner remain admin-only.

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

For command-line calls, first sign in with `curl -c cookies.txt` and retain the cookie jar; include `-b cookies.txt` on later requests. Every POST also needs `-H 'X-Requested-With: perwer'`. `/health` remains unauthenticated.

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

Codes include `FILE_TOO_LARGE`, `UNSUPPORTED_FILE`, `UNREADABLE_FILE`, `MISSING_COLUMNS`, `BAD_DATES`, `FUTURE_DATES`, `NO_SCORABLE_SITES`, `RUN_NOT_FOUND`, `SITE_NOT_FOUND`, `INVALID_CREDENTIALS`, `NOT_AUTHENTICATED`, `SESSION_EXPIRED`, `FORBIDDEN`, `CSRF_FAILED`, `TOKEN_INVALID`, `WEAK_PASSWORD`, `RATE_LIMITED`, and `VALIDATION_ERROR`. Rate-limit responses include `Retry-After`. Unexpected server errors return `INTERNAL_ERROR`; the traceback is logged without returning internal details to the caller.

## Database and retention

Apply schema changes with Alembic:

```bash
alembic upgrade head
```

Each score run stores its owner id, summary counts, and warnings. Each site result stores the watchlist fields plus its full explanation JSON. Raw input rows are not stored. The schema includes users, one-time tokens, audit events, UUID-string IDs, a unique `(run_id, site_id)` constraint, foreign-key cascade deletion, and indexes for run creation time, ownership, and site lookups.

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
