// pretest-v4 / posttest-v4: 20 items per form (author decision 2026-11-25).
// Positions 1-15: the 15 Level 2 items of pretest-v3 / posttest-v3, unchanged (ten v1 items, then
// the five TEST_ITEMS_V3 items). Positions 16-20: five Level 3 items reused from test-items-v2.js,
// one per root connective, with their existing v2 pretest / posttest assignments.
//
// Review: these five Level 3 items, with these assignments, were part of the v2 forms approved by
// the thesis adviser on 2026-11-24, as reported by the author (docs/test-sets-v2.md). The 20-item
// v4 forms as a whole are the author's decision of 2026-11-25; no adviser approval of the v4 forms
// is recorded (docs/test-sets-v4.md).
//
// Design rules, checked by tests/unit/test-items-v4.test.js and enforced by
// src/persistence/publish-test-sets-v4.js:
// - 20 distinct tasks per form under the reservation identity; no task on both forms.
// - 10 of the 20 answers on each form are true (from the truth evaluator).
// - The Level 3 items are not identical or logically equivalent to any other test item, and
//   every practice template related to any v4 item is already excluded by decision C1.
// - Every v4 item is already in the C1 protected set (sourceTestItems), so no practice item
//   becomes newly excluded.
// Answers are never stored here; the truth evaluator computes them.
import { TEST_ITEMS_V2 } from './test-items-v2.js';
import { TEST_ITEMS_V3, TEST_ITEM_V3_ORDER } from './test-items-v3.js';

export const TEST_SET_V4_IDS = Object.freeze({ pretest: 'pretest-v4', posttest: 'posttest-v4' });
export const TEST_FORM_V4_ITEMS = 20;
export const TEST_FORM_V4_TRUE = 10;

// Positions 16-20 of each form: ids from TEST_ITEMS_V2.
export const TEST_ITEM_V4_LEVEL3_ORDER = Object.freeze({
  pretest: Object.freeze(['neg-t1', 'and-t1', 'or-t1', 'imp-t1', 'iff-t2']),
  posttest: Object.freeze(['iff-t2', 'or-t1', 'neg-t1', 'imp-t1', 'and-t1']),
});
export const TEST_ITEMS_V4_LEVEL3 = Object.freeze(TEST_ITEM_V4_LEVEL3_ORDER.pretest.map(id => TEST_ITEMS_V2.find(i => i.id === id)));

// The 20 items of a form from the source files: v1 (docs/published-test-sets.json, passed in),
// then v3 positions 11-15, then the Level 3 items. Labels only; no answers.
export function testFormV4(kind, publishedV1) {
  const pick = (items, id) => items.find(i => i.id === id);
  return [
    ...publishedV1[kind].map((item, i) => ({ position: i + 1, level: 2, itemId: `v1-${i + 1}`, formula: item.formula, variableAssignment: item.variableAssignment })),
    ...TEST_ITEM_V3_ORDER[kind].map((id, i) => ({ position: publishedV1[kind].length + i + 1, level: 2, itemId: id, formula: pick(TEST_ITEMS_V3, id).formula, variableAssignment: pick(TEST_ITEMS_V3, id)[kind] })),
    ...TEST_ITEM_V4_LEVEL3_ORDER[kind].map((id, i) => ({ position: 16 + i, level: 3, itemId: id, formula: pick(TEST_ITEMS_V2, id).formula, variableAssignment: pick(TEST_ITEMS_V2, id)[kind] })),
  ];
}
