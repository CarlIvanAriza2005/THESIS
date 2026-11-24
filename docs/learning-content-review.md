# Learning content for adviser review

Status: **pending adviser review**. Nothing in this file has been reviewed or approved yet.

All new student-facing wording from the adviser-requested beginner-clarity changes lives in one module, `frontend/src/content/learning-content.js`, so the thesis adviser can review and edit it in one place. This file lists every string in that module and where students see it. Changes here are display text only: internal names, API codes, export columns and manuscript terms stay as they are.

Rules the wording follows:

- Plain language. No "mastery", "misconception", "connective" or "Level 3" unless explained.
- Before or during a test, no truth rules (for example "and is true only when both are true"). Symbol names, how to read them, and how to answer are allowed.
- Anything shown before the pre-test is shown identically before the post-test.

To approve or change a string, edit it in `learning-content.js` and record the decision in the last column below. Please give the reviewer's name and the date; nothing is marked approved without them.

## Practice lock (added 2026-11-24)

Practice opens only after the pre-test is submitted. The server refuses practice with the code `PRETEST_REQUIRED`, and the pages show this text instead.

| Key | Text | Shown on | Review |
|---|---|---|---|
| `PRACTICE_LOCKED.title` | Practice opens after the pre-test. | Dashboard, Learn page, exercise page, Study Plan page | pending |
| `PRACTICE_LOCKED.body` | Take the pre-test first so your starting point is recorded. Your practice questions open as soon as you submit it. | same | pending |
| `PRACTICE_LOCKED.action` | Go to the pre-test | Learn page, exercise page, Study Plan page (link to the Tests page) | pending |

## Where to focus after the pre-test (added 2026-11-24)

Shown on the pre-test results screen and on the dashboard until the post-test. Built only from per-operation counts and the rule engine's mistake codes; never a pre-test question. See `docs/pretest-focus.md`.

| Key | Text | Shown on | Review |
|---|---|---|---|
| `OPERATIONS.negation` | Not (¬) | Where to focus | pending |
| `OPERATIONS.conjunction` | And (∧) | Where to focus | pending |
| `OPERATIONS.disjunction` | Or (∨) | Where to focus | pending |
| `OPERATIONS.implication` | If … then (→) | Where to focus | pending |
| `OPERATIONS.biconditional` | If and only if (↔) | Where to focus | pending |
| `FOCUS.title` | Where to focus | results screen, dashboard | pending |
| `FOCUS.intro` | Your pre-test results for each logic operation (¬ ∧ ∨ → ↔), starting with the one to practice first. These are suggestions: you can practice any operation. | results screen, dashboard | pending |
| `FOCUS.score` | {correct} of {total} correct | results screen, dashboard | pending |
| `FOCUS.mistakeLabel` | Most common slip: | results screen, dashboard | pending |
| `FOCUS.practice` | Practice this | results screen, dashboard (link) | pending |
| `FOCUS.suggestedBadge` | Suggested for you | Learn page, on suggested questions | pending |
| `FOCUS.suggestedIntro` | Questions marked "Suggested for you" can show the slip from your pre-test. Try them first, or pick any question. | Learn page | pending |
| `FOCUS.showAll` | Show all practice | Learn page, when filtered | pending |

Mistake types (`MISTAKES`, one per rule-engine code). These describe what the answer did, so they hint at the rule for that operation. They appear after the pre-test and on the dashboard before the post-test, when practice (which teaches the rules) is already open; please confirm that is acceptable.

| Code | Text | Review |
|---|---|---|
| `NEG_TRUE_NOT_INVERTED` | With ¬, keeping the answer true when the part after ¬ is true. | pending |
| `NEG_FALSE_NOT_INVERTED` | With ¬, keeping the answer false when the part after ¬ is false. | pending |
| `AND_ALL_TRUE_REJECTED` | With ∧, answering false when both parts are true. | pending |
| `AND_FALSE_OPERAND_ACCEPTED` | With ∧, answering true when one part is false. | pending |
| `OR_TRUE_OPERAND_REJECTED` | With ∨, answering false when a part is true. | pending |
| `OR_ALL_FALSE_ACCEPTED` | With ∨, answering true when both parts are false. | pending |
| `IMP_TRUE_CASE_REJECTED` | With →, answering false in a case where the statement is true. | pending |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | With →, answering true when the "if" part is true and the "then" part is false. | pending |
| `IFF_MATCH_REJECTED` | With ↔, answering false when both parts have the same value. | pending |
| `IFF_MISMATCH_ACCEPTED` | With ↔, answering true when the two parts have different values. | pending |
