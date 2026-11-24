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
