// Fifteen Level 3 items added to the formal tests for pretest-v2 / posttest-v2
// (25 items per form: the ten pretest-v1 / posttest-v1 items plus these, five per
// root connective). Author decision of 2026-11-23, taken so per-connective scores
// have six possible values instead of three.
//
// Design rules, checked by tests/unit/test-items-v2.test.js:
// - Level 2 cannot supply more items: two variables give only ten non-degenerate
//   meanings and the v1 items already use nine. Every new item is Level 3
//   (three variables, two to four connectives).
// - No item is identical or logically equivalent (under variable renaming) to any
//   exercise template or to any other test item, so adviser decision C1 excludes
//   no additional practice template.
// - The pretest and posttest copy of an item use the same formula and the same
//   root case (for example, the implication's counterexample row) under different
//   assignments, so difficulty is held constant between occasions.
// Answers are never stored here; the truth evaluator computes them.
// Content review by the thesis adviser is recorded separately (docs/test-sets-v2.md).
export const TEST_SET_V2_IDS = Object.freeze({ pretest: 'pretest-v2', posttest: 'posttest-v2' });
export const TEST_ITEM_V2_VERSION = 'test-item-l3-v1';

const T = true, F = false;
const item = (id, formula, rootCase, pre, post) => Object.freeze({ id, formula, rootCase,
  pretest: Object.freeze({ p: pre[0], q: pre[1], r: pre[2] }), posttest: Object.freeze({ p: post[0], q: post[1], r: post[2] }) });

export const TEST_ITEMS_V2 = Object.freeze([
  item('neg-t1', '¬((p∧q)∨r)', 'operand-true', [T, T, T], [T, T, F]),
  item('neg-t2', '¬((p→q)∧r)', 'operand-false', [T, F, T], [T, F, F]),
  item('neg-t3', '¬(p↔(q∧r))', 'operand-true', [F, T, F], [F, F, F]),
  item('and-t1', '(p↔q)∧r', 'all-true', [F, F, T], [T, T, T]),
  item('and-t2', '¬p∧(q∨r)', 'some-false', [T, T, F], [T, F, F]),
  item('and-t3', '(p→q)∧¬r', 'some-false', [F, T, T], [T, F, T]),
  item('or-t1', '(p↔q)∨r', 'some-true', [F, T, T], [F, F, T]),
  item('or-t2', '(p∧¬q)∨(q∧r)', 'all-false', [F, T, F], [F, F, F]),
  item('or-t3', '(p∧q)∨¬(q∨r)', 'some-true', [T, F, F], [F, F, F]),
  item('imp-t1', '(p→q)→r', 'counterexample', [T, T, F], [F, T, F]),
  item('imp-t2', 'p→(q↔r)', 'true-case', [T, T, T], [F, T, T]),
  item('imp-t3', '(p∨q)→¬r', 'true-case', [F, F, T], [T, T, F]),
  item('iff-t1', '(p→q)↔r', 'match', [T, T, T], [T, F, F]),
  item('iff-t2', '(p↔q)↔r', 'mismatch', [F, F, F], [T, T, F]),
  item('iff-t3', 'p↔¬(q∨r)', 'match', [F, T, T], [F, T, F]),
]);

// Positions 11-25 of each form (positions 1-10 keep the v1 order). The pretest
// rotates through the connectives; the posttest uses a different fixed order.
export const TEST_ITEM_V2_ORDER = Object.freeze({
  pretest: Object.freeze(['neg-t1', 'and-t1', 'or-t1', 'imp-t1', 'iff-t1', 'neg-t2', 'and-t2', 'or-t2', 'imp-t2', 'iff-t2',
    'neg-t3', 'and-t3', 'or-t3', 'imp-t3', 'iff-t3']),
  posttest: Object.freeze(['iff-t2', 'or-t3', 'neg-t2', 'imp-t1', 'and-t3', 'or-t1', 'iff-t3', 'neg-t1', 'and-t2', 'imp-t3',
    'or-t2', 'iff-t1', 'imp-t2', 'neg-t3', 'and-t1']),
});
