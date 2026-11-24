// Student-facing wording for the beginner-clarity changes, kept in one module so the thesis
// adviser can review and edit it. Every string is listed in docs/learning-content-review.md.
// STATUS: pending adviser review. This is display text only: internal names, API codes,
// export columns and manuscript terms do not change. Plain language; no truth rules here
// for anything shown before or during a test.
export const CONTENT_STATUS = 'pending adviser review';

// Practice is locked by the server until the pre-test is submitted (409 PRETEST_REQUIRED).
// Shown on the dashboard and the Learn page (and the exercise and study-plan pages).
export const PRACTICE_LOCKED = Object.freeze({
  title: 'Practice opens after the pre-test.',
  body: 'Take the pre-test first so your starting point is recorded. Your practice questions open as soon as you submit it.',
  action: 'Go to the pre-test',
});
