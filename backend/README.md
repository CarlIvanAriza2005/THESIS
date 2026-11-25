# Assessment backend

Install dependencies with `npm ci`; run all tests with `npm test`.

## Local startup

1. Create `backend/.env` using `.env.example`. Configure `DATABASE_URL` for the intended PostgreSQL database and a randomly generated `JWT_SECRET` of at least 32 bytes. Do not commit credentials.
2. Run `npm run migrate`. The runner applies migrations transactionally, records checksums, and skips already-applied files. It refuses changed applied migrations. It does not automatically adopt an existing schema without a migration ledger.
3. Run `npm start`. The API binds to `0.0.0.0` on port 3000 by default and respects `HOST`/`PORT`; use `HOST=127.0.0.1` for loopback-only development. HTTPS termination belongs to deployment; do not expose credential endpoints over public plain HTTP.

The automated integration suite applies all migrations to isolated embedded PostgreSQL instances (PGlite). See [the Phase 1 report](../docs/phase1-stabilization.md) for current results and live-deployment verification limits.

## Authentication

`POST /api/v1/auth/register` accepts only `{ "email": "student@example.test", "password": "your-password" }` and returns 201 with `{ "studentId": "UUID" }`. Email is normalized to lowercase; duplicates return 409. This is self-registration for student accounts only, not instructor/admin provisioning. Email verification and account recovery are not implemented.

`POST /api/v1/auth/login` accepts the same fields and returns `{ "accessToken": "JWT", "tokenType": "Bearer", "expiresIn": <seconds> }`, where `expiresIn` is `ACCESS_TOKEN_MINUTES` × 60 (default 15 minutes, 900; `render.yaml` sets 240 for the evaluation session). Invalid credentials return 401. Passwords are bcrypt hashes with cost 12; passwords must have at least 12 characters and at most 72 UTF-8 bytes. These security choices are engineering defaults, not thesis assessment rules. Passwords and hashes are never returned by the API.

Protected routes require `Authorization: Bearer <token>`. `createJwtAuth` preserves the `authenticate(req, res, next)` interface and sets `req.auth.studentId` only after verifying HS256 signature, issuer, audience, expiration, and UUID subject. Expiration and issued-at claims are required. Tokens expire after 15 minutes. No refresh/revocation system is implemented. The server has no development identity injector; tests also pass real signed tokens through verification.

## Assessment and persistence

`POST /api/v1/exercises/:exerciseId/attempts` accepts `{ response: { finalValue, intermediateValues } }`. Values remain strings `"true"`/`"false"` or null, not JSON booleans. Formula text and variable assignments come from the PostgreSQL exercise repository. No exercise fixtures are seeded into the live question bank.

POST now returns the original 201 acknowledgement contract with a diagnostic URL and server timestamp. The attempt and its violations commit in one transaction, with student ownership taken exclusively from the verified token. `GET /api/v1/attempts/:attemptId/diagnostics` returns the stored diagnostic-results shape; missing and other students' attempts both return 404. Queries use parameters, and failures roll back the attempt and violations together.

A null intermediate response is missing evidence, not a misconception. A parsed incorrect final answer with unsupported attribution has `isCorrect: false` and `violations: []`. The top-level response status describes the final answer only.

`createApp` requires an attempt repository unless `diagnosticOnly: true` is explicitly supplied. That isolated legacy harness is used only for focused route tests; `src/server.js` wires PostgreSQL repositories, JWT authentication, research consent, and the AI feedback provider. The domain layer has no database dependency. It computes diagnostics, difficulty, remediation, and mastery deterministically; mastery requires at least four correct among the latest five scored attempts for the assigned connective. AI provides explanations without changing these decisions.

## Test scope and references

Tests cover bcrypt login, invalid/expired JWTs, owner isolation, persisted response semantics, PostgreSQL constraints, rollback and repeat migrations, plus the existing domain and HTTP regressions. Embedded PostgreSQL executes the actual SQL; tests do not prove connectivity to the unconfigured Windows server.

Implementation references: [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken), [bcrypt.js and its 72-byte input limit](https://github.com/dcodeIO/bcrypt.js), and [node-postgres parameterized queries](https://node-postgres.com/features/queries). Migrations include credential storage, connective progress and adaptive snapshots, feedback audits, separate test records, CTA, and versioned research acknowledgments.

## Authentication rate limits

`express-rate-limit` protects POST /api/v1/auth/login (normally 10 requests per IP per 15 minutes) and POST /api/v1/auth/register (normally 15 requests per IP per 15 minutes). A separate login cap always allows at most 10 attempts per normalized email per 15 minutes across IPs. Independent IP counters include successful, failed, and malformed submissions and run before JSON parsing. The account cap runs after parsing and before credential work. Other endpoints do not consume these quotas.

For the shared-network evaluation (one supervised lab session; 30 complete datasets, 33-35 students recruited, all behind one IP), configure both `AUTH_EVALUATION_STARTS_AT` and `AUTH_EVALUATION_ENDS_AT` as UTC ISO timestamps. During that bounded window only (at most eight hours), the IP budgets become 120 login and 60 registration requests per 15 minutes; the account cap stays 10. Blank dates retain ordinary operation. See [the design comparison, activation procedure, and real concurrent-authentication proof](../docs/evaluation-auth-limits.md).

Blocked requests return HTTP 429 with `{ "error": { "code": "AUTH_RATE_LIMITED", "message": "Too many sign-in attempts. Please wait up to 15 minutes before trying again." } }` (registration uses "registration" instead of "sign-in"). Responses include standard RateLimit headers; blocked responses include Retry-After seconds. The frontend's existing error handler displays this message.

Limits use the middleware's default in-memory store: appropriate for one backend process, reset on restart, not shared across replicas. Keep Render manual scaling at one instance, autoscaling disabled, and one Node worker; use a shared store before increasing these. Express trust proxy defaults to disabled and production startup accepts `TRUST_PROXY_HOPS` for a verified ingress topology. The middleware retains its IPv6 subnet handling. Do not blindly trust arbitrary forwarding headers. Shared networks still share the finite IP budget; the evaluation schedule increases capacity without exempting campus traffic. Counters carry across schedule boundaries, and the account cap can temporarily block even a correct password after exhaustion.

## Research consent preparation

See [research consent configuration and rollout](../docs/research-consent.md). `RESEARCH_CONSENT_MODE=disabled` is the development/preparation default. Before participant evaluation, supply the approved published document through `RESEARCH_CONSENT_FILE` and set the mode to `required`. Both existing and new accounts must explicitly accept the current document before protected learning APIs can be used. Draft documents cannot be activated, and no existing account is given inferred consent.

Configuration: src/security/auth-rate-limits.js (relative to backend). Reference: https://express-rate-limit.mintlify.app/reference/configuration
# Production deployment

See [deployment audit and Render/Vercel instructions](../docs/deployment.md) for current production settings. `npm run start:prod` reads platform environment variables without loading `.env`. Set `NODE_ENV=production`, `CORS_ORIGINS` to exact frontend origins, and the documented proxy hop setting; the server now defaults to `0.0.0.0` and respects `PORT`. This supersedes earlier loopback-only startup notes below. No deployment was performed during preparation.


## Pre-Test / Post-Test

See [test-mode.md](../docs/test-mode.md) for migration 005, explicit fixed-set creation, the separate test API and UI, and administration defaults. Test answers use separate tables and never invoke the practice assessment service or AI provider.

The current forms are `pretest-v5` / `posttest-v5`, with 15 items each: 10 Level 2 and 5 Level 3 (author decision changed 2026-11-25; [test-sets-v5.md](../docs/test-sets-v5.md)). They replace the 20-item v4, which stays as published, retired. To publish them on a database that already has the earlier versions, do it on local `thesis_dev` first, and ask before writing to Render:

1. `node --env-file=.env scripts/publish-test-sets-v5.js` is a dry run (READ ONLY). Check that each form has 8 true answers and that no practice item is newly excluded.
2. `node --env-file=.env scripts/publish-test-sets-v5.js --write --allow-v4-sessions` creates the v5 sets and retires v4 (and v3 if still active). Pass `--allow-v4-sessions` only after confirming that existing sessions on those sets are not participant data.

Production gets the sets through the content copy.

## Participant accounts (pre-created)

Students do not register. The researchers pre-create the participant accounts (author decision 2026-11-25). The system sends no email (no verification, password reset or notifications), so the addresses are only sign-in names.

1. In `backend/.env` (never committed), set `PARTICIPANT_PASSWORD` to the shared password: 12–72 characters. `.env.example` has the placeholder.
2. Run `npm run participants:create`. This runs `node --env-file-if-exists=.env scripts/create-participants.js`; add `-- --dry-run` first to see what it would do without writing.
   - **Defaults:** 35 accounts, Student1@gmail.com to Student35@gmail.com, display name "Student", participant codes Student1 to Student35.
   - **Options:** `--count`, `--start`, `--prefix`, `--domain`, `--name`, `--site-url` and `--out` override the defaults.
   - **Existing emails** are skipped. An existing account whose password differs is reported, left unchanged and gets no slip.
   - **Password:** hashed with the app's bcrypt code (cost 12) and never printed.
3. Two files are written to `backend/private/`, which is gitignored:
   - `participants-<date>.csv`: email and participant code;
   - `slips-<date>.html`: 10 slips per A4 page with the site URL, the email, the password, and the instruction line.

   The site URL is `--site-url`, or else the first `CORS_ORIGINS` entry. For printing, pass the deployed frontend URL. Rerunning regenerates both files and creates nothing new.
4. Set `STUDENT_SELF_REGISTRATION=false` (default `true`). Sign-up is then refused with 403 `REGISTRATION_CLOSED`, and the register page says "Use the account on your slip." Sign-in is unaffected.

With `RESEARCH_CONSENT_MODE=required`, a new participant must accept consent before anything else, including the pre-test: tests and learning routes answer 403 `RESEARCH_CONSENT_REQUIRED` until then. Local development defaults to `disabled`.

## Admin dashboard (read-only)

A read-only dashboard for the research team (author decision 2026-11-25), at `/admin` in the frontend. Migration 016 adds the admin role (`admin_accounts`) and the participant code on each account.

1. In `backend/.env` (never committed), set `ADMIN_PASSWORD`: 12–72 characters. `.env.example` has the placeholder.
2. Run `npm run admin:create -- --email admin@example.com`. This runs `node --env-file-if-exists=.env scripts/create-admin.js`.
   - The password is hashed with the app's bcrypt code and never printed.
   - Rerunning leaves an existing admin unchanged; add `--update-password` to set the password from `ADMIN_PASSWORD` again.
   - An email that belongs to a student account is refused.
3. Sign in at `/login` with that email. Admins see only `/admin`, never the student pages; the API answers 403 `ADMIN_ACCOUNT` on every student route. Students get 403 on every admin route, and the `/admin` page tells them it is for the research team only.

Pages:
- **Participants:** one row per participant code, refreshed every 30 s.
- **Misconceptions:** mistake codes by pre-test, practice and post-test, overall and per connective.
- **Mastery:** participants who reached mastery, per connective.
- **CTA:** mean raw score and CTA%, bands, and mean level per question, hardest first.
- **Student detail:** practice attempts and mastery per connective, and mistake codes by phase.

How it works:
- Every figure comes from `analyzeStudy`, the function `scripts/analyze-study.js` uses. It runs on the research export rows (`collectRemediationExport`), read in one READ ONLY transaction. Only GET exists; any other method answers 405.
- Admin accounts are never exported. Test accounts (the `e2e-test-` prefix) are in no statistic and no list.
- Codes only: the participant code (Student1 …), or a stable pseudonym for an account without one. Never a name or an email.
- The dashboard covers every non-admin, non-test account, including accounts that have not consented yet (shown as consent "—"). The research analysis covers consented students only. For the same student the numbers are identical.
- Participant codes are recorded by `npm run participants:create`. Rerunning it records the code on existing participant accounts that still use the participant password.

## Critical Thinking Transfer Tasks (CTA)

The CTA is ordered multiple choice and is scored automatically when the student submits (author decision 2026-11-25). There are no raters and no researcher accounts. Details are in [cta-interface.md](../docs/cta-interface.md).

To set it up on a database (do this on local `thesis_dev` first; ask before writing to Render):

1. `npm run migrate` applies migration 015.
2. `node --env-file=.env scripts/publish-cta-ordered-choice.js` is a dry run. Check its output.
3. `node --env-file=.env scripts/publish-cta-ordered-choice.js --write` publishes `docs/cta-ordered-choice-v2.json` as `author-reviewed` and retires the earlier instruments.
4. After an actual review, change the status with `node --env-file=.env scripts/set-cta-review-status.js cta-ordered-choice-v2 <status> "<reference>" [--write]`. Without `--write` it is a dry run.

Students reach the CTA from their submitted post-test (`/cta/:posttestId`). Before the post-test is submitted, the API answers 409 `POSTTEST_REQUIRED`. The researcher export writes `cta_responses.csv`, and `scripts/analyze-study.js` reads it.
