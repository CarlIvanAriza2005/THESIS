// pretest-v5 / posttest-v5: 15 items per form (author decision changed on 2026-11-25: 15 items,
// not the 20 of v4). Positions 1-10: the ten v1 items, unchanged (docs/published-test-sets.json).
// Positions 11-15: five Level 3 items reused from test-items-v2.js, one per root connective, with
// their existing v2 pretest / posttest assignments. The five v3-only Level 2 items (neg-l2,
// and-l2, or-l2, imp-l2, iff-l2) are dropped. Supersedes v4 (and v3); v4 stays as published.
//
// Review: every item here, with these assignments, was on the v2 forms approved by the thesis
// adviser on 2026-11-24, as reported by the author (docs/test-sets-v2.md): the ten v1 items at
// positions 1-10 and these five Level 3 items. The 15-item v5 selection is the author's decision
// of 2026-11-25; no adviser approval of the v5 forms is recorded (docs/test-sets-v5.md).
//
// Design rules, checked by tests/unit/test-items-v5.test.js and enforced by
// src/persistence/publish-test-sets-v5.js:
// - 15 distinct tasks per form under the reservation identity; no task on both forms.
// - 8 of the 15 answers on each form are true, 7 false (from the truth evaluator).
// - The Level 3 items are not identical or logically equivalent to any other test item, and
//   every practice template related to any v5 item is already excluded by decision C1.
// - Every v5 item is already in the C1 protected set (sourceTestItems).
// Answers are never stored here; the truth evaluator computes them.
import { TEST_ITEMS_V2 } from './test-items-v2.js';

export const TEST_SET_V5_IDS = Object.freeze({ pretest: 'pretest-v5', posttest: 'posttest-v5' });
export const TEST_FORM_V5_ITEMS = 15;
export const TEST_FORM_V5_TRUE = 8;

// Positions 11-15 of each form: ids from TEST_ITEMS_V2.
export const TEST_ITEM_V5_LEVEL3_ORDER = Object.freeze({
  pretest: Object.freeze(['neg-t1', 'and-t1', 'or-t1', 'imp-t1', 'iff-t1']),
  posttest: Object.freeze(['iff-t1', 'or-t1', 'neg-t1', 'imp-t1', 'and-t1']),
});
export const TEST_ITEMS_V5_LEVEL3 = Object.freeze(TEST_ITEM_V5_LEVEL3_ORDER.pretest.map(id => TEST_ITEMS_V2.find(i => i.id === id)));

// The 15 items of a form from the source files: v1 (docs/published-test-sets.json, passed in),
// then the Level 3 items. Labels only; no answers.
export function testFormV5(kind, publishedV1) {
  return [
    ...publishedV1[kind].map((item, i) => ({ position: i + 1, level: 2, itemId: `v1-${i + 1}`, formula: item.formula, variableAssignment: item.variableAssignment })),
    ...TEST_ITEM_V5_LEVEL3_ORDER[kind].map((id, i) => {
      const spec = TEST_ITEMS_V2.find(t => t.id === id);
      return { position: publishedV1[kind].length + i + 1, level: 3, itemId: id, formula: spec.formula, variableAssignment: spec[kind] };
    }),
  ];
}
