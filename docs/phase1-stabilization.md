# Phase 1 stabilization report

Date: 2026-10-15. Scope: extend the existing React, Express, and PostgreSQL application and prepare participant evaluation. This increment implements Phase 1; Phases 2 and 3 were inspected and planned below. No production deployment or live database migration was performed.

Follow-up: [shared-network evaluation authentication](evaluation-auth-limits.md) adds scheduled IP budgets and a permanent per-account login cap. The original Phase 1 results below describe the earlier checkpoint; the follow-up report contains the current design and verification.

## Existing architecture

- `backend/src/server.js` composes Express, PostgreSQL repositories, JWT authentication, and the AI feedback provider. `app.js` installs exact-origin CORS, authentication quotas before JSON parsing, owner authentication, and the learning/test/CTA routes.
- Application services orchestrate deterministic formula parsing, truth evaluation, supported violation identification, remediation, and mastery. Persistence stores attempts, violation evidence, connective progress, and historical adaptive snapshots transactionally, with student/connective locking.
- Mastery is at least four correct among the latest five **scored** attempts for the exercise's assigned target connective. Missing/unscorable answers are excluded. Mastery can be lost as the window changes.
- Exercise APIs serve a stored catalog. Existing scripts and tests use the AI exercise service and independent candidate validation; runtime catalog generation is not yet template based.
- The frontend uses React/Vite, React Router, Context, Tailwind, and KaTeX. JWTs live in tab-scoped session storage. Server authorization remains authoritative.
- PostgreSQL migrations run transactionally under an advisory lock, with a checksum ledger. The new consent table is additive migration 009; migrations 001–008 were not edited.
- The workspace has no `.git` directory. Changes were made in place; Git history/diff and earlier credential rotation could not be verified.

## Phase 1 changes

| Area | Files | Result |
| --- | --- | --- |
| CORS regression | `backend/tests/integration/cors.test.js` | Corrected the mock-header assertion to expect `Access-Control-Allow-Origin`; working CORS middleware is unchanged. |
| Authentication verification | `backend/tests/integration/auth-rate-limit.test.js` | Added malformed-JSON, unrelated-route/preflight, spoofed forwarding-header, and trusted single-hop client-isolation coverage. Middleware and thresholds remain unchanged. |
| Consent persistence | `backend/database/migrations/009_research_acknowledgments.sql`, `backend/src/persistence/research-consent-repository.js`, `backend/src/persistence/repositories.js` | Stores separate affirmative acknowledgments, JWT-derived owner, document version/hash/snapshot, and database timestamp. Repeated acceptance preserves the first record; historical versions remain available. |
| Consent API and configuration | `backend/src/config/research-consent.js`, `backend/config/research-consent.example.json`, `backend/src/application/services/research-consent.service.js`, `backend/src/api/routes/research-consent.routes.js`, `backend/src/app.js`, `backend/src/server.js`, `backend/.env.example` | Authenticated status/acceptance endpoints and server enforcement for protected learning APIs. Default disabled preparation mode rejects enrollment. Required mode fails startup for absent, draft, or incomplete documents. Existing accounts receive no inferred consent. |
| Consent interface | `frontend/src/pages/ConsentPage.jsx`, `frontend/src/context/ResearchConsentContext.jsx`, `frontend/src/app/App.jsx`, `frontend/src/api/client.js`, `frontend/src/pages/HomePage.jsx`, `frontend/src/styles.css` | Small consent screen with two unchecked controls, decline/sign-out, document review link, retry on status failure, and session-scoped access checks. Backend checks prevent browser bypass. |
| Backend consent tests | `backend/tests/fixtures/research-consent.js`, `backend/tests/unit/research-consent.test.js`, `backend/tests/integration/research-consent.test.js`, `backend/tests/integration/auth-persistence.test.js` | Config validation, explicit acceptance, owner/version enforcement, persistence and migration regressions. |
| Browser verification | `frontend/playwright.consent.config.js`, `frontend/playwright.config.js`, `frontend/tests/research-consent.spec.js`, `frontend/tests/support/research-consent-server.js`, `frontend/tests/support/research-consent-preview.js`, `frontend/tests/support/research-consent-fixture.js`, `frontend/package.json` | Dedicated consent browser suite using isolated Express/PGlite and real JWTs, without production accounts or AI calls. The normal browser configuration excludes this dedicated suite so it cannot accidentally target the developer's running backend. |
| Deployment/documentation | `render.yaml`, `docs/deployment.md`, `docs/research-consent.md`, `backend/README.md`, `frontend/README.md`, this report | Single-instance Render configuration, explicit manual autoscaling checks, current PostgreSQL TLS distinctions, consent activation instructions, and corrected stale architecture notes. Existing Vercel SPA configuration remains suitable. |

No runtime dependency or technology-stack changes were needed.

## Automated verification

Final verification completed successfully on Node 22.19.0. The full backend command exited 0 with **263 tests: 261 passed, 0 failed, 2 skipped** in 18.61 seconds. Nine nested consent integration checks are included in the total. Local raw output is in `backend/phase1-backend-tests.log` (ignored generated output).

- Baseline `cd backend; npm test`: **243 tests, 240 passed, 1 failed, 2 skipped**, exit 1. The sole failure was the known CORS assertion (29.68 seconds).
- After the assertion correction, focused CORS tests: **2 passed, 0 failed**.
- After rate-limit coverage additions, focused CORS/auth-limiter tests: **8 passed, 0 failed**.
- Focused consent unit/integration plus existing authentication-persistence tests: **28 passed, 0 failed, 0 skipped** (25.72 seconds).
- Final complete backend suite, `cd backend; npm test`: **263 tests, 261 passed, 0 failed, 2 skipped**, exit 0 (18.61 seconds).
- Isolated real-API browser suite, `cd frontend; npm run test:consent`: **5 passed, 0 failed** (50.8 seconds), using headless Edge. Covers existing/new accounts, both unchecked acknowledgments, persistence/reload, review after acceptance, direct API/UI access blocking, decline/sign-out, and status/save failure retries. The separate original live-environment browser suite was not rerun.
- Frontend `npm run build`: passed, 60 modules transformed. The browser suite also rebuilt the final source into an isolated production artifact. Vite reports the existing class of >500 kB main-chunk warning (approximately 571 kB); code splitting was outside this stabilization increment.
- Render manifest parsed successfully under YAML 1.1 and 1.2; one instance, startup command, environment declarations, and string `"off"` were verified. Vercel JSON and installed PostgreSQL connection-string TLS semantics were checked locally. These checks do not establish live provider state.

Focused Node tests used `--experimental-test-isolation=none` after the execution sandbox blocked spawning a test child process (`EPERM`). The Vite build was rerun successfully with local process execution permission after the same sandbox limitation. The final full backend suite used its normal process isolation with execution permission. These infrastructure failures were not application assertion failures.

The two opt-in backend tests are a live OpenAI round trip (requires `OPENAI_API_KEY`) and real multi-connection PostgreSQL concurrency coverage (requires `RUN_PG_RACE_TESTS` and `DATABASE_URL`). PGlite runs real PostgreSQL SQL semantics but does not establish managed-database connectivity or prove multi-connection locking behavior.

## Remaining work before participant evaluation

1. Supply and review the actual study and privacy information: purpose, procedures, risks/benefits, voluntary participation, withdrawal, research/privacy contacts, data use/sharing/retention/deletion, and AI processing. The committed example is deliberately incomplete and unpublished. Configure `RESEARCH_CONSENT_MODE=required` and `RESEARCH_CONSENT_FILE` only with the finalized published document. Consent collection is prepared, not active by default.
2. Apply migration 009 to the intended PostgreSQL environment through the existing migration runner. This increment only migrates isolated test databases. Rehearse backup/restore and consent version changes before evaluation.
3. Verify the **live** Render service has manual scaling set to **1**, autoscaling disabled, and one Node process. The manifest expresses this requirement but cannot prove dashboard state; an existing autoscaling configuration can override `numInstances`. Counters reset at process restart/deploy. No shared rate-limit store was introduced.
4. Verify actual origins, the deployed API URL, trusted ingress hop count, database TLS/connectivity, external access restrictions, and backup settings on Render/Vercel/PostgreSQL. Confirm rotation of the example credentials identified by the earlier audit. Hosting accounts were not connected or changed.
5. Rehearse account provisioning and sign-in on the participant network. The [follow-up evaluation schedule](evaluation-auth-limits.md) supports 40 participants with temporary **120 login / 60 registration requests per IP per 15 minutes**, plus a permanent **10 login attempts per account** cap. Ordinary IP limits remain 10/15 outside the configured schedule. Avoid deployment during participant sessions.
6. Run the two opt-in backend tests in the intended staging setup, then rehearse the full participant journey. Research consent withdrawal/data deletion remain researcher-managed processes; signing out does not retract an earlier acknowledgment or delete an account.

## Next incremental phases

Phase 2: extend the bounded owner/target-scoped history passed to remediation with existing violation identifiers and prior mastery. Add introductory, targeted-refresher, and persistent-misconception profiles with explicit evidence and unit/integration coverage. Preserve the 80% rolling-five mastery window, failure-based difficulty reduction, Level 1 floor, and retry behavior. AI explanations should receive trusted profile context without selecting scores or mastery.

Phase 3: add verified formula templates to the existing catalog workflow, enumerate reproducible assignment variations, and compute every answer through the current truth evaluator. Keep the existing difficulty classifier. Replace raw-formula-only duplicate identity with canonical parsed structure plus assignment, following the reservation code's existing convention, so different valid assignments are accepted and equivalent notation duplicates are rejected. Preserve reserved test-item exclusions and AI explanation/contextual remediation support.

The current raw-formula duplicate check and uniform remediation are known Phase 2/3 work, not changed in this increment. The 10-course expansion, category certificates, and major interface redesign remain excluded.
