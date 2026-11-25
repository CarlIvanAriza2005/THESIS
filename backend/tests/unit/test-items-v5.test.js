import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { reservationKey } from '../../src/domain/logic/reservation-identity.js';
import { formulaRelation } from '../../src/domain/logic/test-overlap.js';
import { EXERCISE_TEMPLATES, TEST_OVERLAP_EXCLUDED } from '../../src/config/exercise-templates.js';
import { TEST_ITEMS_V2 } from '../../src/config/test-items-v2.js';
import { TEST_ITEMS_V3 } from '../../src/config/test-items-v3.js';
import { testFormV5, TEST_ITEM_V5_LEVEL3_ORDER, TEST_ITEMS_V5_LEVEL3 } from '../../src/config/test-items-v5.js';
import { sourceTestItems } from '../../src/persistence/protected-test-items.js';

// pretest-v5 / posttest-v5 (author decision changed on 2026-11-25): ten v1 items + five Level 3 items from v2.
const CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
const form = kind => testFormV5(kind, v1);
const key = i => reservationKey(i.formula, i.variableAssignment);
const truth = i => evaluateFormula(parseFormula(i.formula), i.variableAssignment).correctValue;

test('15 items per form: the ten v1 items unchanged at 1-10, then the five Level 3 items in the decided order; no v3-only item', () => {
  for (const kind of ['pretest', 'posttest']) {
    const all = form(kind);
    assert.equal(all.length, 15);
    assert.deepEqual(all.slice(0, 10).map(i => [i.formula, i.variableAssignment]), v1[kind].map(i => [i.formula, i.variableAssignment]));
    for (const i of all.slice(0, 10)) assert.equal(classifyDifficulty(parseFormula(i.formula)).level, 2, `${kind} ${i.formula}`);
    for (const i of all.slice(10)) assert.equal(classifyDifficulty(parseFormula(i.formula)).level, 3, `${kind} ${i.formula}`);
    for (const c of Object.values(CONNECTIVE)) assert.equal(all.filter(i => parseFormula(i.formula).type === c).length, 3, `${kind} ${c}`);
    for (const dropped of TEST_ITEMS_V3) assert.ok(!all.some(i => i.formula === dropped.formula), `${dropped.id} is dropped`);
  }
  assert.deepEqual([...TEST_ITEM_V5_LEVEL3_ORDER.pretest], ['neg-t1', 'and-t1', 'or-t1', 'imp-t1', 'iff-t1']);
  assert.deepEqual([...TEST_ITEM_V5_LEVEL3_ORDER.posttest], ['iff-t1', 'or-t1', 'neg-t1', 'imp-t1', 'and-t1']);
});

test('the Level 3 items are the v2 items with their v2 assignments, one per root connective', () => {
  const expected = {
    'neg-t1': ['¬((p∧q)∨r)', [true, true, true], [true, true, false]],
    'and-t1': ['(p↔q)∧r', [false, false, true], [true, true, true]],
    'or-t1': ['(p↔q)∨r', [false, true, true], [false, false, true]],
    'imp-t1': ['(p→q)→r', [true, true, false], [false, true, false]],
    'iff-t1': ['(p→q)↔r', [true, true, true], [true, false, false]],
  };
  const abc = ([p, q, r]) => ({ p, q, r });
  for (const item of TEST_ITEMS_V5_LEVEL3) {
    const [formula, pre, post] = expected[item.id];
    assert.deepEqual([item.formula, item.pretest, item.posttest], [formula, abc(pre), abc(post)], item.id);
    assert.equal(parseFormula(item.formula).type, CONNECTIVE[item.id.split('-')[0]], item.id);
    assert.equal(item, TEST_ITEMS_V2.find(i => i.id === item.id), 'reused, not copied');
  }
});

test('8 of the 15 answers on each form are true, 7 false (truth evaluator)', () => {
  for (const kind of ['pretest', 'posttest']) assert.equal(form(kind).filter(truth).length, 8, kind);
});

test('no task twice on a form and no formula-and-assignment pair on both forms (reservation identity)', () => {
  for (const kind of ['pretest', 'posttest']) assert.equal(new Set(form(kind).map(key)).size, 15, kind);
  const pre = new Set(form('pretest').map(key));
  for (const i of form('posttest')) assert.equal(pre.has(key(i)), false, i.formula);
});

test('the Level 3 items are not identical or logically equivalent to any other test item; no Level 2 relation is new', () => {
  const allTests = [...v1.pretest, ...v1.posttest, ...TEST_ITEMS_V2, ...TEST_ITEMS_V3];
  for (const item of TEST_ITEMS_V5_LEVEL3) {
    const ast = parseFormula(item.formula);
    assert.deepEqual(allTests.filter(o => o.formula !== item.formula && formulaRelation(ast, parseFormula(o.formula))).map(o => o.formula), [], item.id);
  }
  // Positions 1-10 are v1 unchanged: any formula-level equivalences among them were already on the v1 forms.
  for (const kind of ['pretest', 'posttest']) {
    const all = form(kind);
    for (let i = 0; i < 15; i++) for (let j = i + 1; j < 15; j++) {
      if (formulaRelation(parseFormula(all[i].formula), parseFormula(all[j].formula))) assert.ok(j < 10, `${kind} ${i + 1} ~ ${j + 1} is new in v5`);
    }
  }
});

test('every practice template related to a v5 item is already excluded by C1, and the C1 set covers all 15 items of both forms', () => {
  const excluded = new Set(TEST_OVERLAP_EXCLUDED);
  const protectedKeys = new Set(sourceTestItems().map(key));
  for (const kind of ['pretest', 'posttest']) {
    for (const item of form(kind)) {
      const ast = parseFormula(item.formula);
      for (const t of EXERCISE_TEMPLATES.filter(t => formulaRelation(ast, parseFormula(t.formula)))) assert.ok(excluded.has(t.id), `${item.formula} relates to template ${t.id}`);
      assert.ok(protectedKeys.has(key(item)), `${kind} ${item.position} not in the C1 protected set`);
    }
  }
});
