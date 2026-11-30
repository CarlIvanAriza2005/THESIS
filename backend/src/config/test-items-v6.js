// pretest-v6 / posttest-v6: 20 items per form (author decision 2026-11-26: back from 15 to 20).
// The v6 forms are the v4 forms, item for item and in the same order (src/config/test-items-v4.js):
// positions 1-10 the ten v1 items, 11-15 the five Level 2 items of TEST_ITEMS_V3 (dropped in v5,
// restored here), 16-20 five Level 3 items from TEST_ITEMS_V2. v4 used iff-t2, not v5's iff-t1:
// with iff-t1 a form would have 11 true answers of 20, breaking the 10-of-20 balance.
// Published under new set ids because v4 is retired and published sets are never edited or reused.
//
// Earlier 15-item results (v3, v5) are never rescored or edited: they keep their raw correct / total.
// Screens may show them converted to this length as a labelled display value only
// (src/domain/test-score.js).
//
// Review: every item here was on the v2 forms approved by the thesis adviser on 2026-11-24, as
// reported by the author (docs/test-sets-v2.md), except the five Level 2 items, which the author
// added in v3 (no adviser approval recorded, docs/test-sets-v3.md). No adviser approval of the
// v6 forms is recorded (docs/test-sets-v6.md).
//
// Design rules, checked by tests/unit/test-items-v6.test.js and enforced by
// src/persistence/publish-test-sets-v6.js:
// - 20 distinct tasks per form under the reservation identity; no task on both forms.
// - 10 of the 20 answers on each form are true (from the truth evaluator).
// - Every v6 item is already in the C1 protected set (sourceTestItems).
// Answers are never stored here; the truth evaluator computes them.
import { TEST_FORM_V4_ITEMS, TEST_FORM_V4_TRUE, TEST_ITEM_V4_LEVEL3_ORDER, testFormV4 } from './test-items-v4.js';
import { TEST_ITEM_V3_ORDER } from './test-items-v3.js';

export const TEST_SET_V6_IDS = Object.freeze({ pretest: 'pretest-v6', posttest: 'posttest-v6' });
export const TEST_FORM_V6_ITEMS = TEST_FORM_V4_ITEMS;   // 20
export const TEST_FORM_V6_TRUE = TEST_FORM_V4_TRUE;     // 10
export const TEST_ITEM_V6_LEVEL2_ORDER = TEST_ITEM_V3_ORDER;
export const TEST_ITEM_V6_LEVEL3_ORDER = TEST_ITEM_V4_LEVEL3_ORDER;

// The 20 items of a form from the source files (the v4 form). Labels only; no answers.
export const testFormV6 = testFormV4;
