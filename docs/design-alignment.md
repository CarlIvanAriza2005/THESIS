# Design alignment: what was applied

Implemented 2026-10-21 against the team's system design, keeping everything already built and approved. Uncommitted and not deployed.

## Applied

| Design element | Implementation |
| --- | --- |
| Navigation `Home \| Learn \| Progress \| Profile` | `PracticeShell.jsx`. "Learn" is the existing exercise library. Tests are reached from Home and Progress; sign-out is on Profile. |
| Sign-up fields | Full name (required in the form), confirm password (checked in the browser), optional school/section. The API accepts `fullName` and `schoolSection` as **optional**, so existing clients and accounts keep working. Login still accepts only email and password. After sign-up the student is signed in automatically and lands on the dashboard (if that fails, they go to the sign-in page). |
| Dashboard: greeting, status line, one adaptive main button, summary cards | `GET /api/v1/dashboard` (`dashboard.service.js`) picks the button by fixed rules: unfinished test → continue it; pre-test not submitted → take it (even while no pre-test is published, because practice is locked until then); open Study Plan items (if enabled) → review them; a connective not mastered → continue/start practicing; all five mastered and post-test not taken → take it; otherwise → view progress. The button locks nothing itself: practice is locked by the server until the pre-test is submitted (`docs/test-mode.md`, "Practice opens after the pre-test"), and the response carries `practiceOpen` so the page can say so. The API sends codes only (`nextAction.action`; needs-attention `kind` and `connective`); the wording is in `frontend/src/content/learning-content.js` (`NEXT_ACTIONS`, `DASHBOARD`). The endpoint works during an active test so the student can return to it. |
| Profile | `GET/PUT /api/v1/profile` (name, school/section; email read-only) and `POST /api/v1/profile/password` (current password required; a wrong one returns 400 so the browser doesn't treat it as an expired session; rate-limited to 10 attempts per student per 15 minutes, process-local like the other limits). The page also links to research and privacy information and has sign-out. |
| Progress: test results, mistake review, remediation history | `GET /api/v1/progress/history`. Mistake review shows the formula, the student's answer, the correct answer, and the explanation already delivered (stored, never regenerated, so no AI cost). Attempts on exercises now reserved for a test are left out. Remediation history lists past extra-practice and difficulty-drop decisions with their profile label. |
| "Why was I wrong?" and AI helpfulness rating | The explanation panel is titled "Why was I wrong?" and has Helpful / Not helpful buttons. `POST /api/v1/attempts/:id/explanation/rating` stores the rating on the explanation's existing audit row, only for an explanation actually delivered for the student's own attempt; the latest rating wins. Also available in mistake review. |
| Landing page (5 sections) and footer | `/` (public; signed-in visitors go to the dashboard). The copy describes the system as it is: five connectives, rule-based checking and remediation, AI only for explanations and never in tests. The footer reads `frontend/src/config/site.js`. **Institution, department, researchers, adviser, and contact are left blank to fill in; blank fields are not shown.** |
| Study Plan reached contextually, not in the navigation bar | Already built (remediation-v2, default off): linked from Home and Progress. |
| Rule-based decisions; AI only explains; AI never in tests | Already true and unchanged. |

**Database:** migration `010_profile_and_feedback_ratings.sql` is additive. It adds optional `students.full_name` and `school_section` and a rating on `feedback_request_logs`, with no backfill. Render's start command runs pending migrations automatically. `thesis_dev` has not been migrated (it is still missing 009 and 010).

## Not applied (conflicts with approved decisions)

| Design element | Why |
| --- | --- |
| 10 courses, 3 categories, 2 levels per course, enrollment | Not approved; the system covers the five connectives. |
| Pre-test locks levels; 70% pass mark; course recommendations | Conflicts with the fixed pre/post-test research instruments and the approved 80% rolling mastery. |
| Post-test gating and retries; final assessment | Same conflict; not approved. |
| Certificates; admin course, question, and rule editors | Postponed; rules stay versioned in code so they stay fixed during data collection. |
| Laravel, MySQL, Inertia | The agreed stack is React, Express, PostgreSQL. |
| Forgot password | Needs an email service the system doesn't have. |

## Tests

Backend: `tests/unit/dashboard.test.js` and `tests/integration/account-features.test.js` (real sign-up, login, and JWTs on PGlite). Two existing tests now expect 10 migrations instead of 9; no other existing assertion changed. Browser (mocked, no screenshots): `frontend/tests/design-features.spec.js`.
