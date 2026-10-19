# Frontend - Phase 1

React, Tailwind CSS, Context API, React Router and KaTeX. Layout: src/app (routing), src/pages, src/context, src/api, src/components.

Start the existing backend on port 3000, then run `npm ci` and `npm run dev` here. Open http://127.0.0.1:5173. Vite proxies /api to the real backend; no mock service or seeded browser responses. A deployed build needs the equivalent /api reverse proxy and history fallback to index.html.

Registration creates a real account, then login obtains a JWT. Sessions use sessionStorage (tab-scoped, survives reload, cleared on logout or expiry). Context owns UI state, api/client.js attaches Authorization headers. Expiry timers, focus checks, startup expiry detection and authenticated 401 responses return users to login. Invalid login credentials remain form errors. Passwords and tokens are never logged. The browser route guard is for navigation; server authorization remains authoritative.

Sign-in and registration requests allow 60 seconds for concurrent lab bcrypt processing; other API requests retain their 15-second deadline. The form stays busy while waiting. See [shared-network evaluation limits and verification](../docs/evaluation-auth-limits.md) for the backend schedule and account/IP quotas.

`npm run build` verifies production compilation. `npm run test:e2e` uses locally installed Edge against running frontend/backend and creates a unique real test account; it does not mock backend requests. Screenshots are saved to docs/frontend-phase1. No practice/assessment UI beyond the reusable API client is implemented in Phase 1.

Tailwind follows the official Vite plugin setup: https://tailwindcss.com/docs/installation/using-vite

## Phase 2

/app links to the real exercise catalog at /exercises. /exercises/:exerciseId renders KaTeX and true/false inputs for intermediate steps and final answer, submits through the API client, retrieves diagnostics, and asynchronously displays owner-scoped AI feedback. Correct retry and difficulty-drop messaging follows the server response. Not-found, offline, and unavailable-feedback states are visible and actionable.

The paid live browser test is opt-in: in PowerShell set `$env:RUN_LIVE_AI_TESTS = '1'`, then run `npx playwright test tests/exercise.spec.js`. It registers a real test account, makes a real AI call, tests a correct retry, and saves screenshots to docs/frontend-phase2. The real backend must have OPENAI_API_KEY configured. Ordinary e2e runs skip this paid test. No API key belongs in frontend configuration.

## Phase 3

/progress reads the real /api/v1/progress endpoint. Run `npx playwright test tests/progress.spec.js` with frontend and backend running to create a real test account, submit seven assessment attempts, and verify mastery, in-progress and untouched states. No AI calls or database state overrides. Screenshots and the actual response are saved in docs/frontend-phase3. This test adds a new uniquely named test account on each run.
# Deployment configuration

See [deployment audit and Render/Vercel instructions](../docs/deployment.md). Production API requests use `VITE_API_BASE_URL`, including `/api/v1`, configured at build time. Its default `/api/v1` uses the local Vite proxy in development. Never expose backend secrets using VITE_* variables.

## Research consent preparation

When the backend requires research consent, signed-in users are routed to `/consent` before entering the workspace. Separate unchecked controls collect research consent and privacy acknowledgment. Acceptance is persisted by the backend for the displayed document version/hash; browser state cannot bypass the backend gate. A declined user is signed out without an acknowledgment. The workspace's Research and privacy link lets users reread the current information.

Consent is disabled by default until the research team supplies approved information. See [research consent configuration](../docs/research-consent.md) and [current Phase 1 verification](../docs/phase1-stabilization.md). `npm run test:consent` runs focused browser tests against an isolated Express/PGlite backend; it does not use the live database or AI provider.

