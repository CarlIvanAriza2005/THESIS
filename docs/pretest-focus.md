# Where to focus after the pre-test

Adviser request (reported by the author, 2026-11-24): after the pre-test, direct students to practice on what they got wrong, without revealing any pre-test item. All wording is in `frontend/src/content/learning-content.js` (`OPERATIONS`, `FOCUS`, `MISTAKES`), pending adviser review (`docs/learning-content-review.md`).

## What students see

- **Pre-test results screen:** the score (unchanged), then "Where to focus". For each logic operation (¬ ∧ ∨ → ↔) it shows the number of correct final answers out of the items for that operation, weakest first, and the most common slip the rule engine recorded for that operation, in plain words. A "Practice this" link opens the Learn page filtered to that operation, with questions that can show the slip first, marked "Suggested for you".
- **Dashboard:** the same list once the pre-test is submitted, until the post-test is submitted. It is not shown while a test is unfinished.
- **Post-test results:** unchanged; no focus list.

These are suggestions only. Scoring, mastery, difficulty and the practice library are untouched; every operation stays open (the Learn page has "Show all practice").

## No pre-test item leaves the server

The post-test reuses the pre-test formulas, so no formula, truth value, student answer, correct answer, item ID or question position is returned. `GET /api/v1/tests/focus` returns only

```json
{ "status": "available", "areas": [ { "operation": "implication", "correct": 1, "total": 5, "mistake": "IMP_COUNTEREXAMPLE_ACCEPTED" } ] }
```

(`status: "no-pretest"` with no areas before the pre-test; 409 `TEST_ACTIVE` during a test). The summary is computed server-side in `backend/src/domain/logic/pretest-focus.js` from the latest submitted pre-test's stored diagnostics: an item counts for its main operation; the mistake is the violation code recorded most often for that operation at any step of any item (ties follow the engine's fixed order); operations are ordered by share correct, then course order (¬ ∧ ∨ → ↔). The dashboard's `focus` field carries the same areas.

## Practice this

`GET /api/v1/exercises/focus?operation=…&mistake=…` (behind the practice lock) returns the IDs and levels of practice exercises for that operation that can reveal the mistake, chosen by `selectFocusedPractice` (the remediation-v2 exposure rule: the diagnostic engine decides whether an item can show the slip; Level 1 upward to the first level that has any; items revealing it at the final answer first; structures interleaved). It reads only the practice catalog, which already excludes reserved test items. The separate Study Plan UI (`STUDY_PLAN`) stays off. Without a mistake code, the link just filters by operation.

## Tests

`backend/tests/unit/pretest-focus.test.js` (ordering, mistake mapping and ties, output fields), `backend/tests/integration/pretest-focus.test.js` (response shape and no item data, ordering, mistake mapping, dashboard until the post-test, locked and validated suggestions, post-test results unchanged), `frontend/tests/focus.spec.js` (mocked: results screen, buttons, dashboard, Learn page ordering, post-test results unchanged).
