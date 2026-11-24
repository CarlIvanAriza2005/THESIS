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

// The five logic operations, named in plain words with their symbols (display only; the
// code and API keep negation, conjunction, disjunction, implication, biconditional).
export const OPERATIONS = Object.freeze({
  negation: Object.freeze({ symbol: '¬', name: 'Not' }),
  conjunction: Object.freeze({ symbol: '∧', name: 'And' }),
  disjunction: Object.freeze({ symbol: '∨', name: 'Or' }),
  implication: Object.freeze({ symbol: '→', name: 'If … then' }),
  biconditional: Object.freeze({ symbol: '↔', name: 'If and only if' }),
});
export const operationLabel = operation => (OPERATIONS[operation] ? `${OPERATIONS[operation].name} (${OPERATIONS[operation].symbol})` : operation);

// "Where to focus" after the pre-test (results screen; dashboard until the post-test).
// Built only from per-operation counts and mistake codes; never a pre-test question.
export const FOCUS = Object.freeze({
  title: 'Where to focus',
  intro: 'Your pre-test results for each logic operation (¬ ∧ ∨ → ↔), starting with the one to practice first. These are suggestions: you can practice any operation.',
  score: (correct, total) => `${correct} of ${total} correct`,
  mistakeLabel: 'Most common slip:',
  practice: 'Practice this',
  suggestedBadge: 'Suggested for you',
  suggestedIntro: 'Questions marked "Suggested for you" can show the slip from your pre-test. Try them first, or pick any question.',
  showAll: 'Show all practice',
});

// The rule engine's mistake codes, in plain words (what the answer did, not a pre-test question).
export const MISTAKES = Object.freeze({
  NEG_TRUE_NOT_INVERTED: 'With ¬, keeping the answer true when the part after ¬ is true.',
  NEG_FALSE_NOT_INVERTED: 'With ¬, keeping the answer false when the part after ¬ is false.',
  AND_ALL_TRUE_REJECTED: 'With ∧, answering false when both parts are true.',
  AND_FALSE_OPERAND_ACCEPTED: 'With ∧, answering true when one part is false.',
  OR_TRUE_OPERAND_REJECTED: 'With ∨, answering false when a part is true.',
  OR_ALL_FALSE_ACCEPTED: 'With ∨, answering true when both parts are false.',
  IMP_TRUE_CASE_REJECTED: 'With →, answering false in a case where the statement is true.',
  IMP_COUNTEREXAMPLE_ACCEPTED: 'With →, answering true when the "if" part is true and the "then" part is false.',
  IFF_MATCH_REJECTED: 'With ↔, answering false when both parts have the same value.',
  IFF_MISMATCH_ACCEPTED: 'With ↔, answering true when the two parts have different values.',
});
