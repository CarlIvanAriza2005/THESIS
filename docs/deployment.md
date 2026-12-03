# Deployment audit and manual guide

Prepared 2026-09-27; deployment configuration reviewed 2026-10-15. No hosting resources were created, no deployment was performed, and no live migrations were run during either preparation. Current provider settings have not been inspected.

Historical verification (2026-09-27): frontend `npm run build` exited 0 (52 modules transformed; one non-blocking >500 kB bundle warning, main JS about 548 kB). Backend `npm test`: 231 total, 230 passed, 0 failed, 1 skipped. These are historical results, not the current Phase 1 run. See [the Phase 1 report](phase1-stabilization.md) for current results and remaining work. Set VITE_API_BASE_URL to the actual backend URL before deploying to separate hosting.

## Audit findings

- Runtime DATABASE_URL, JWT_SECRET and OPENAI_API_KEY are read only from process.env in pool.js, server.js and openai-provider.js. No production fallback secret is provided.
- **The 2026-09-27 audit found a database password and JWT signing secret in backend/.env.example** and replaced both with placeholders. Confirm the exposed values were rotated before deployment; editing the example does not rotate credentials or invalidate copies previously shared. Rotation has not been verified during the current review. That earlier audit found no OpenAI key hardcoded in application source.
- `.env` and `.env.*` are ignored, except `.env.example`. Never put actual secrets in the example. Source, scripts and documentation were scanned for copies of configured secret values and key/connection-string patterns. Such a scan is not a guarantee against every possible secret format.
- This directory is not a Git repository. Commit status/history could not be audited; “never committed” cannot be confirmed. Inspect the repository you eventually publish. Test-only JWT keys are intentionally hardcoded in tests and not used by production startup.
- Backend previously bound to 127.0.0.1. It now defaults to 0.0.0.0, respects PORT and HOST, and has a production start command that does not load a local .env file.
- Frontend previously used only relative /api/v1 calls through a development proxy. It now supports VITE_API_BASE_URL. The local Vite proxy remains at http://127.0.0.1:3000 for development only.
- CORS now allows exact origins from CORS_ORIGINS (comma-separated, no path or trailing slash), handles Authorization/Content-Type preflight before authentication, and rejects unlisted browser origins. No wildcard origins or cookie credentials. Authentication still protects API access; CORS is not authentication.
- Added /health (process liveness only; not a database-readiness check), Node 22.x engine settings, and frontend/vercel.json for SPA deep links.

## Recommended route: Render backend/Postgres, Vercel frontend

This matches the existing long-running Express server and static Vite build without converting the backend to serverless functions. Use a paid Render web service if you want its dedicated pre-deploy migration command; Render documents that feature as paid-service-only. A startup migration alternative is below. Review the current plan limits and costs before creating resources. [Render deployment commands](https://render.com/docs/deploys)

### 1. Prepare a source repository yourself

Use Node 22 locally. Create/connect your own Git repository containing backend, frontend, docs and their lockfiles. Before committing, inspect `git status --short` and `git diff --cached`; `.env` files, node_modules, logs, dist and test reports must not appear. `git ls-files backend/.env frontend/.env` should print nothing. Do not publish local database dumps or credential files. No Git initialization, commit, push, or provider connection has been performed for you.

### 2. Create managed PostgreSQL on Render

1. In Render, choose New > Postgres. Name it for this deployment and use PostgreSQL 17 to match the local installation.
2. Choose a region, then use that same region for the backend. Pick a suitable plan and storage size; review its retention/expiration terms.
3. After it is available, copy its **Internal Database URL** into the backend service's DATABASE_URL setting, not into source files. Local Windows tools use the External Database URL instead. Configure TLS according to the connection type below.

Render internal connections support optional TLS using self-signed certificates. To require TLS with this project's installed driver, append `?sslmode=require&uselibpqcompat=true` to the internal URL (use `&` if it already has query parameters). This encrypts the private-network connection without authenticating its certificate; use it only for the internal Render hostname in the same account and region. For the external hostname, use `?sslmode=verify-full` to verify Render's managed certificate and hostname. Restrict external database access to the required administrator IPs, or disable it when unused. [Render Postgres connection guide](https://render.com/docs/postgresql-creating-connecting)

The installed `pg-connection-string` 2.14.0 treats `sslmode=require` alone as `verify-full`, which conflicts with Render's self-signed internal certificate. Explicit `uselibpqcompat=true` selects libpq's `require` semantics for that connection. Never set `NODE_TLS_REJECT_UNAUTHORIZED=0` or globally disable TLS verification. These settings were checked against the installed parser using dummy URLs; a live TLS connection remains unverified. [Driver connection-string semantics](https://github.com/brianc/node-postgres/tree/master/packages/pg-connection-string#tcp-connections)

This guide describes a fresh database; it does not copy thesis_dev's records. Confirm backups, restore access, retention, PostgreSQL version, and region on the actual database before participant evaluation.

### 3. Configure the Render backend

The root [render.yaml](../render.yaml) records the backend's single-instance configuration and starts migrations before the existing single-process production command. It does not define or provision a database. Before connecting it, choose the service name, compute plan, and region to match the intended database. No plan or region is hardcoded: Render applies defaults for a new service, including a paid compute default, so inspect those choices before creating resources. Existing-service autoscaling must be disabled separately as described below. [Render Blueprint reference](https://render.com/docs/blueprint-spec)

For manual configuration, create or update the intended Web Service with:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root Directory | backend |
| Build Command | npm ci --omit=dev |
| Pre-Deploy Command | Unset with the default startup migration command below |
| Start Command | npm run migrate && npm run start:prod |
| Health Check Path | /health |
| Region | Same as Postgres |
| Manual Scaling | Exactly 1 instance |
| Autoscaling | Disabled |
| Automatic Deploys | Off during participant evaluation; deploy deliberately |

**Required single-instance verification:** open the service's Compute page, disable both CPU and memory autoscaling toggles if available, save, then set Manual Scaling to **1** and save. Verify the dashboard shows one running instance after deployment, and keep `npm run start:prod` launching `node src/server.js` without a cluster manager or additional workers. Recheck after any hosting configuration change. Render's `numInstances: 1` applies only to manual scaling; it does not disable an existing autoscaling configuration. This file expresses the required configuration, but does not prove the live service follows it. [Render scaling controls](https://render.com/docs/scaling), [Blueprint scaling fields](https://render.com/docs/blueprint-spec#scaling)

Authentication counters live in each Node process. Normally, login allows 10 attempts and registration allows 15 attempts per IP per 15 minutes. The optional bounded evaluation schedule raises those IP budgets to 120/60; a separate normalized-account login cap always remains 10 across IPs. See [shared-network evaluation configuration and tests](evaluation-auth-limits.md). Restarts and deploys reset the counters. Render starts a replacement process during a zero-downtime deploy, so schedule deploys outside participant sessions and avoid claiming that limits survive a deployment. A shared rate-limit store is required before adding replicas or Node workers. [Render deployment lifecycle](https://render.com/docs/deploys#zero-downtime-deploys)

Set these environment variables in Render's dashboard:

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| DATABASE_URL | Managed database's internal URL with the TLS parameters described above |
| JWT_SECRET | New random secret, at least 32 bytes; do not reuse the exposed example |
| OPENAI_API_KEY | Your server-side API key, for the current real feedback provider |
| CORS_ORIGINS | https://YOUR-FRONTEND.vercel.app (replace with actual assigned domain) |
| HOST | 0.0.0.0 |
| TRUST_PROXY_HOPS | Verified ingress hop count; normally 1 for direct Render ingress, re-evaluate if adding another proxy |
| RESEARCH_CONSENT_MODE | `disabled` for preparation; `required` before participant evaluation |
| RESEARCH_CONSENT_FILE | With required mode, path to the approved published consent/privacy JSON available to the backend |
| AUTH_EVALUATION_STARTS_AT | Optional scheduled start, ISO UTC timestamp ending in Z; blank for ordinary IP limits |
| FEEDBACK_PROMPT_VERSION | `v4` (pinned in render.yaml); `v5` adds annotation context. Any other value stops startup |
| REMEDIATION_TARGETING | `on` for the evaluation (pinned in render.yaml); code default `off` |
| ABOUT_FORMULA_NOTE | `off` for the evaluation (pinned in render.yaml); code default `off` |
| AUTH_EVALUATION_ENDS_AT | Required alongside the start, positive window at most eight hours; automatically returns to ordinary limits |
| STUDENT_SELF_REGISTRATION | `false` for the study: participants use pre-created accounts (`npm run participants:create`). Code default `true`; only `true` or `false` |
| ASSESSMENTS | Code default `on`. `off` for a demonstration session only: no test or CTA can be started and practice opens without the pre-test. Set back to `on` (or remove) afterwards |
| QUICK_SIGN_IN | Code default `off`. `on` for a supervised session: one-click sign-in, accounts numbered 1, 2, 3, ..., at most 60 per network per 15 minutes without any session dates. Switch off afterwards |
| DB_POOL_MAX | Optional, default 10; keep below the database pooler's connection limit |
| PARTICIPANT_PASSWORD | Only where `create-participants.js` runs; the backend service itself does not read it |
| ADMIN_PASSWORD | Only where `create-admin.js` runs (`npm run admin:create -- --email …`); the backend service does not read it. Migration 016 adds the admin role |

The Blueprint uses `sync: false` for secret and deployment-specific values: enter them in Render's initial setup. On existing services, verify or add those values manually because later Blueprint syncs ignore `sync: false` entries. [Render secret-value configuration](https://render.com/docs/blueprint-spec#prompting-for-secret-values)

The committed Blueprint explicitly uses `RESEARCH_CONSENT_MODE=disabled` for preparation. Before participant evaluation, complete institutional review of the consent and privacy text, provision the approved published JSON file, change the Blueprint's mode to `required`, and add `RESEARCH_CONSENT_FILE` to the service environment. Resolve relative paths from the backend service root. Keep the Blueprint and dashboard consistent so a later sync cannot disable the consent requirement. Required mode fails startup without a valid published document. Draft text is not approved consent and must not be presented as such. Verify acceptance recording and access enforcement before enrolling participants.

Let Render supply PORT. Generate a signing secret locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and copy it only into secret settings. Never place secrets in VITE_* variables. Verify forwarding-header handling against the actual ingress: client-supplied headers must not let a client change its rate-limit identity. An incorrect hop count can pool all participants under the proxy's IP or trust a forged client IP.

Render requires public services to bind to 0.0.0.0 and provides HTTPS termination. [Render web services](https://render.com/docs/web-services)

You can reserve/identify the Vercel project domain before launching the backend. If it changes, update CORS_ORIGINS and redeploy the backend with the new environment. List each permitted preview URL explicitly; do not allow every vercel.app subdomain. With no origins configured, production startup fails instead of silently accepting all origins.

### 4. Run migrations as part of deploying

The Blueprint and default manual configuration run all pending migrations at startup. Confirm the logs show `Migrations applied successfully.` The runner records checksums, serializes migration execution with a PostgreSQL advisory lock, and skips previously applied files; never edit applied migrations.

Use this Render Start Command:

```sh
npm run migrate && npm run start:prod
```

This reruns the idempotent migration runner at each startup, and a migration failure prevents startup. If your chosen paid service supports a dedicated pre-deploy command, you may instead set `npm run migrate` there and change the Start Command to `npm run start:prod`; keep the Blueprint consistent with that choice. Do not put migrations in the frontend build. No migrations were applied to Render by this preparation task.

A fresh database has no exercises. After checking the author-reviewed input and validation policy, you can separately run `node scripts/seed-author-exercises.js` in the backend service's shell where available. That command writes data and validation artifacts; only run it deliberately. The manual test seed is restricted to thesis_dev and is not a production seeder. Existing accounts and attempt history also stay local unless explicitly migrated.

### 5. Deploy the frontend on Vercel

1. Import the same repository in Vercel; set Root Directory to `frontend` and Framework Preset to Vite.
2. Set Node to 22.x, Install Command `npm ci`, Build Command `npm run build`, Output Directory `dist`.
3. Add **VITE_API_BASE_URL=https://YOUR-BACKEND.onrender.com/api/v1** to the Production environment. Include `/api/v1`; do not point it at localhost or append a route such as `/auth/login`.
4. Deploy. Vercel builds the app and serves dist. `frontend/vercel.json` rewrites client navigation to index.html; existing assets are served normally.
5. Copy the actual frontend origin into Render's CORS_ORIGINS if it differs from your planned domain, then redeploy the backend with the new environment.
6. Rebuild/redeploy the frontend whenever VITE_API_BASE_URL changes: it is embedded at build time, not read dynamically by the user's browser.

Vercel documents Vite build environment variables and SPA rewrites in its [Vite guide](https://vercel.com/docs/frameworks/frontend/vite). Configure Production and Preview scopes separately; previews need their own approved origin/backend configuration. Do not add DATABASE_URL, JWT_SECRET or OPENAI_API_KEY to the frontend project.

### 6. Verify manually after you deploy

Visit `https://YOUR-BACKEND.onrender.com/health` and check for `{ "status": "ok" }`. Open the frontend, register/login, load an exercise, submit a response, and retrieve its diagnostic. Inspect browser Network requests: they must target the deployed backend; OPTIONS should succeed for your origin. Refresh a nested frontend route to verify the SPA rewrite. A browser CORS error usually means the frontend origin is absent/mismatched; a 401 requires a valid bearer token; an empty question bank requires intentional seeding.

Record the actual service URL, manual instance count of 1, disabled autoscaling, verified proxy hop count, migration success, database backup/restore settings, and any authentication evaluation schedule. None of those live settings were verified by this repository review. `/health` proves process liveness only; exercise and auth smoke tests check PostgreSQL connectivity and the actual pipeline. Outside the scheduled window, verify the 11th login/IP and 16th registration/IP request receive HTTP 429 with `Retry-After`. During evaluation, verify 40 distinct participant accounts can sign in on the shared network while the 11th attempt against one account remains blocked even from another IP. Use separate test accounts, rehearse actual response latency, and include a buffer for late sign-ins before schedule expiry. Running a live AI explanation may incur provider cost, so do that only when you intend to test it.

### 7. Evaluation day checklist (one supervised session)

The study runs as one supervised session in one computer laboratory (manuscript tracked changes, 2026-11-24). Students take the pre-test, practise, then take the post-test immediately after. That is about three hours, for 33-35 students sharing the lab's single public IP. No new limits are needed; set and verify these two existing controls.

**1. `TRUST_PROXY_HOPS` = `1`** (direct Render ingress; set in Render's dashboard, `sync: false` in `render.yaml`).
- **Why it matters:** the login and registration limits count requests per client IP. With `1`, Express reads the client address added by Render's single proxy hop, so the lab's students share one budget keyed to the lab's public IP.
- **If set to `0`:** every request appears to come from Render's proxy, so all users anywhere share one budget.
- **If set too high:** a client could forge `X-Forwarded-For` and spread requests over invented addresses.
- **Re-check:** whenever a CDN or another proxy is added in front of Render.

**2. Authentication evaluation window: `AUTH_EVALUATION_STARTS_AT` and `AUTH_EVALUATION_ENDS_AT`.**
- **Format:** both are required, as ISO UTC timestamps ending in `Z`. The window may last at most 8 hours; the start is inclusive and the end exclusive.
- **What it does:** inside the window each IP may make 120 login and 60 registration requests per 15 minutes. Outside it, the ordinary limits of 10 and 15 apply. The 10-per-account login cap applies at all times.
- **Timing:** cover the whole session plus a buffer, and load the values with one deploy or restart *before* the session.

```dotenv
# EXAMPLE ONLY: replace the date. Session 08:00-11:00 Asia/Manila (UTC+8) on 2026-12-03,
# window 07:30-11:30 local time (30 minutes either side). In UTC the start falls on the previous day.
AUTH_EVALUATION_STARTS_AT=2026-12-02T23:30:00Z
AUTH_EVALUATION_ENDS_AT=2026-12-03T03:30:00Z
```

**Budget check for 35 students on one IP** (per 15-minute window, during the evaluation window):

| What happens | Requests | Budget |
| --- | --- | --- |
| Everyone registers at the start | 35, plus a few resubmissions | 60 registrations |
| Registration signs each student in automatically | 35 | 120 logins |
| Everyone signs in again within the same 15 minutes (worst case) | +35, so 70 in total | 120 logins |
| One student mistypes a password repeatedly | up to 10 | 10 per account |

**On the day:**
- **Sessions:** sign-in tokens have no expiry (author decision 2026-11-26), so a student is never signed out during a session. A student who closes the tab signs back in, and their unsubmitted test answers are restored in that browser.
- **Before the window opens:** don't let the class register. The ordinary limit is 15 registrations per IP per 15 minutes.
- **Instances:** keep exactly one instance with autoscaling off. The counters live in the process.
- **During the session:** don't deploy or restart. That would interrupt students, and it also resets the counters.
- **Records:** note the window you set alongside the other deployment records above.
