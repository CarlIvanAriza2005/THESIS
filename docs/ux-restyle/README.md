# Exercise, feedback, and dashboard UX pass

Screenshots: exercise.png, feedback.png, dashboard.png; mobile checks: exercise-mobile.png and dashboard-mobile.png. Captured from the actual React frontend with deterministic browser-intercepted API fixtures. No live accounts, attempts, or AI calls were created for these screenshots.

Changes: plain-language connective/level label, full-width True/False choices retaining native radio semantics, T/F shortcuts, notation dialog, sticky session countdown with under-two-minute warning, separate system verdict and explanation panel, one visible primary feedback action, and dashboard status icons alongside text and existing accuracy meters.

Renew session opens a password-confirmation dialog using the existing AuthContext.login call. It is not a silent token refresh: the API has no refresh-token endpoint. No API endpoints, request payloads, routes, authentication policy, or assessment decisions were changed.

Drafts use additive React component state above the route tree. They are scoped to the signed-in email and exercise, survive route navigation, and clear after successful submission or sign-out. They do not survive a full page reload. Existing authentication/session storage is unchanged; passwords and drafts are not persisted to browser storage.

Browser verification: from frontend, start `npm run dev -- --port 5174`, then run `npx playwright test tests/ux-restyle.spec.js`. The test verifies the unchanged attempt payload, selection shortcuts, accessible glossary/Escape, draft restoration, session renewal, feedback action hierarchy, dashboard meters and mobile overflow. The production build passes with the existing large-bundle warning.
