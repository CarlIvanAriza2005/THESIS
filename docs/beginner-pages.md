# Beginner pages

Adviser-requested changes to make the system clearer for beginners (2026-11-25). All wording is in `frontend/src/content/learning-content.js`, pending adviser review (`docs/learning-content-review.md`); the lesson cards' text is on the server (`backend/src/content/lesson-cards.js`).

| Page or part | Where | Notes |
|---|---|---|
| "Before you start" guide | `/guide` (signed in; linked from the Learn page and the dashboard card) and on the Tests page before starting either test | Identical before the pre-test and the post-test. "I've read this" starts the test; resuming an unfinished test does not show it again. No truth rules; the worked example for (p → q) ∧ r shows only the order of steps. |
| Symbol sheet | `/symbols` (public, printable) | Symbol, name, how to read it, code form (none for → and ↔). Buttons and site chrome are hidden when printing. |
| Lesson cards | Learn page filtered to one operation (open), and each practice exercise (collapsed) | Loaded from `GET /api/v1/exercises/lessons`, locked until the pre-test is submitted (409 `PRETEST_REQUIRED`); nothing is shown before then. Meaning, everyday example, truth table (computed by the rule engine), code example, a common mistake. |
| Landing page | `/` | New "What is this?" section: propositions, p/q/r, the operations table, the session flow. Section 1's implication example is now a reading only ("if p, then q"); no truth rule remains on any page a student can see before the pre-test. |
| Tests page | `/tests` | "Pre-test" / "Post-test" and the question count from the published set; raw set IDs are never shown (also on the results page). |
| Dashboard | `/app` | Step tracker Consent → Pre-test → Practice → Post-test → Tasks → Questionnaire. Current step from existing data: no submitted pre-test → Pre-test; pre-test but no post-test → Practice; post-test but no CTA submission → Tasks (`tasksSubmitted` from the dashboard API); otherwise Questionnaire (outside the system). Consent is done whenever the dashboard is shown. Plus a "New to logic? Read the guide" card. |

Tests: `frontend/tests/pages.spec.js` (mocked): the guide before both tests is identical and the test starts only after "I've read this"; Pre-test/Post-test and "15 questions" without set IDs; guide reachable from Learn; symbol sheet table and print view; lesson cards absent before the pre-test and loaded from the server after it; landing "What is this?"; the step tracker for each state; and a sweep of every page a student can see before the pre-test (landing, login, register, symbol sheet, guide, dashboard, Tests page and its guide, locked Learn page) for truth-rule wording. Backend: `tests/unit/dashboard.test.js` (`tasksSubmitted`).
