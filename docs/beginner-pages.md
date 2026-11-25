# Beginner pages

Adviser-requested changes to make the system clearer for beginners (2026-11-25). All wording is in `frontend/src/content/learning-content.js`, pending adviser review (`docs/learning-content-review.md`); the lesson cards' text is on the server (`backend/src/content/lesson-cards.js`).

| Page or part | Where | Notes |
|---|---|---|
| "Before you start" guide | `/guide` (signed in; linked from the Learn page and the dashboard card) and on the Tests page before starting either test | Identical before the pre-test and the post-test. "I've read this" starts the test; resuming an unfinished test does not show it again. No truth rules; the worked example for (p → q) ∧ r shows only the order of steps. |
| Symbol sheet | `/symbols` (public, printable) | Symbol, name, how to read it, code form (none for → and ↔). Buttons and site chrome are hidden when printing. |
| Lesson cards | Learn page filtered to one operation (open), and each practice exercise (collapsed) | Loaded from `GET /api/v1/exercises/lessons`, locked until the pre-test is submitted (409 `PRETEST_REQUIRED`); nothing is shown before then. lesson-cards-v2 (author text, 2026-11-25): on every card the same four parts in order: rule, truth table (computed by the rule engine; a real table with a caption, column headers, T/F read aloud as true/false, and the result column in bold), example, and common mistake. The code example follows. |
| Landing page | `/` | New "What is this?" section: propositions, p/q/r, the operations table, the session flow. Section 1's implication example is now a reading only ("if p, then q"); no truth rule remains on any page a student can see before the pre-test. |
| Tests page | `/tests` | "Pre-test" / "Post-test" and the question count from the published set; raw set IDs are never shown (also on the results page). |
| Dashboard | `/app` | Step tracker Consent → Pre-test → Practice → Post-test → Tasks → Questionnaire. Current step from existing data: no submitted pre-test → Pre-test; pre-test but no post-test → Practice; post-test but no CTA submission → Tasks (`tasksSubmitted` from the dashboard API); otherwise Questionnaire (outside the system). Consent is done whenever the dashboard is shown. Plus a "New to logic? Read the guide" card. |

Tests: `frontend/tests/pages.spec.js` (mocked): the guide before both tests is identical and the test starts only after "I've read this"; Pre-test/Post-test and "15 questions" without set IDs; guide reachable from Learn; symbol sheet table and print view; lesson cards absent before the pre-test and loaded from the server after it; landing "What is this?"; the step tracker for each state; and a sweep of every page a student can see before the pre-test (landing, login, register, symbol sheet, guide, dashboard, Tests page and its guide, locked Learn page) for truth-rule wording. Backend: `tests/unit/dashboard.test.js` (`tasksSubmitted`).

## Practice exercise screen (2026-11-25)

Existing behaviour and APIs are kept (submission, drafts, T/F shortcuts, diagnosis, AI explanation and rating, about-formula note, suggested practice, remediation messages, the lock). The English reading toggle is on hold.

- **Glossary split:** `SymbolGlossary` (symbol, name, how to read it, code form) is the safe part, shown on test pages (same on both tests) and matching the guide's table. The practice glossary adds each operation's meaning from the server's lesson cards (`GET /exercises/lessons`, behind the lock); the old hard-coded rule text is gone from the site code.
- **Symbols:** every symbol in a formula has a tooltip with its name ("∧ (and)"), and the names are listed under the formula.
- **Values:** coloured chips, "p = TRUE" green and "q = FALSE" red.
- **Steps one at a time:** "Step 1 of 2: what is the value of p → q?" with that part of the formula highlighted, then the final answer; previous/next buttons; the practice step note stays. Every step must be answered before checking (as before: the first unanswered step is shown).
- **Large True/False buttons** (radio inputs underneath, so keyboard and screen readers work as before).
- **Feedback after a wrong answer, in this order:** which step was wrong (from the rule engine's diagnosis: the first violation by step order, else the final answer), its correct value, the explanation, then a "Next exercise" button (same operation, current level, catalog order). The remediation and progress block follows as before.
- **Guided first exercise:** `/practice/demo`, linked from the Learn page and each exercise. The demo (exercise, correct values, explanations) comes from `GET /exercises/demo`, behind the lock; the browser checks the answers itself, so nothing is posted, saved, scored or counted, and no draft is kept. A note explains each field.

Tests: `frontend/tests/exercise-screen.spec.js` (mocked: tooltips, chips, one step at a time with highlight, large buttons, the answer-every-step check, feedback order, the split glossary, and the demo making no POST, keeping no draft, and being locked before the pre-test); `backend/tests/unit/learning-content.test.js` (demo values, no test-item overlap, rules kept off the public bundle); the lock test covers `/exercises/demo`.
