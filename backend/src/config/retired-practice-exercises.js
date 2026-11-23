// Practice exercises withdrawn from practice, each with its reason. This list is the
// source of truth: scripts/retire-practice-exercises.js applies it to a database
// (exercises.retired_at / retired_reason, migration 012; rows and attempt history are
// kept), and tests/unit/practice-c1.test.js treats these items as inactive when it
// checks decision C1 across every practice source. Items are matched by version plus
// the reservation identity of formula and truth values, so the entry holds in any
// database seeded from the same sources, whatever the row ID.
export const RETIRED_PRACTICE_EXERCISES = Object.freeze([
  Object.freeze({
    version: 'author-reviewed-28-v1',
    source: 'docs/author-exercises-28/input.json, row 19',
    formula: 'p→q',
    variableAssignment: Object.freeze({ p: true, q: true }),
    retiredOn: '2026-11-24',
    decidedBy: 'author',
    reason: 'Fails adviser decision C1: identical to the formula of pretest-v2 #4 and logically equivalent to pretest-v2 #8 and posttest-v2 #1 and #10.',
  }),
]);
