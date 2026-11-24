// Five Level 2 items for pretest-v3 / posttest-v3 (15 items per form: the ten pretest-v1 /
// posttest-v1 items in their v1 order, positions 1-10, plus these at positions 11-15, three
// per root connective). Author decision of 2026-11-25: 15 items, Level 2 only, because the
// adviser said the 25-item tests were too long. Supersedes the 25-item v2 forms (their Level 3
// items stay reserved from practice).
//
// Design rules, checked by tests/unit/test-items-v3.test.js:
// - Every item is Level 2 (two variables) and has the root connective its id names.
// - Each form has 15 distinct tasks; no formula-and-assignment pair is on both forms under
//   the reservation identity. Four formulas are symmetric in p and q, so the two copies never
//   use mirrored values.
// - The pretest and posttest copy of an item share formula and root case.
// - Each formula is equivalent only to existing test items or to templates already excluded
//   by adviser decision C1, so no active practice item becomes newly excluded.
// - 8 of the 15 answers on each form are true.
// Answers are never stored here; the truth evaluator computes them.
// Published by the author on local thesis_dev on 2026-11-25 (tests were too long); no adviser
// approval of the five new items is recorded (docs/test-sets-v3.md).
export const TEST_SET_V3_IDS = Object.freeze({ pretest: 'pretest-v3', posttest: 'posttest-v3' });
export const TEST_ITEM_V3_VERSION = 'test-item-l2-v1';

const T = true, F = false;
const item = (id, formula, rootCase, pre, post) => Object.freeze({ id, formula, rootCase,
  pretest: Object.freeze({ p: pre[0], q: pre[1] }), posttest: Object.freeze({ p: post[0], q: post[1] }) });

export const TEST_ITEMS_V3 = Object.freeze([
  item('neg-l2', '¬(p↔q)', 'operand-true', [T, T], [F, F]),
  item('and-l2', '¬(p∧q)∧p', 'some-false', [T, T], [F, T]),
  item('or-l2', '¬p∨¬q', 'some-true', [F, F], [T, F]),
  item('imp-l2', '¬q→¬p', 'true-case', [F, T], [T, T]),
  item('iff-l2', '¬p↔¬q', 'match', [T, T], [F, F]),
]);

// Positions 11-15 of each form (positions 1-10 keep the v1 order).
export const TEST_ITEM_V3_ORDER = Object.freeze({
  pretest: Object.freeze(['neg-l2', 'and-l2', 'or-l2', 'imp-l2', 'iff-l2']),
  posttest: Object.freeze(['iff-l2', 'or-l2', 'neg-l2', 'imp-l2', 'and-l2']),
});
