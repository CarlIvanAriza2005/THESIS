# Phase 1 verification

Frontend: http://127.0.0.1:5173/login. Backend: http://127.0.0.1:3000, accessed through the Vite /api proxy.

Verified with Playwright and installed Microsoft Edge against the real backend and PostgreSQL database. No route interception or backend mocks. The test creates a unique test account on each run; passwords and bearer values are not printed or saved in this report.

- Unauthenticated /app redirects to /login.
- Registration returns 201; login returns 200 and opens the protected workspace.
- Reload preserves the tab session.
- API client sends Bearer authorization; a nonexistent owner-scoped diagnostic returns 404 rather than 401.
- Logout clears session storage; incorrect credentials stay on the login form with a readable error.
- Advancing the browser clock past JWT expiration redirects to login.
- A token with an invalid signature is rejected by the real backend and redirects to login.
- Mobile layout has no horizontal overflow; no browser page errors.

Screenshots: login.png, register.png, workspace.png, expired.png, mobile-login.png.

Only Phase 1 is implemented. Phase 2 is awaiting user review.

The committed files here are refreshed only when the spec runs with UPDATE_UX_SCREENSHOTS=1; by default it writes them to frontend/test-results/ (gitignored).
