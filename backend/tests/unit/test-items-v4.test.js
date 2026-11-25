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
import { TEST_ITEMS_V3, TEST_ITEM_V3_ORDER } from '../../src/config/test-items-v3.js';
import { testFormV4, TEST_ITEM_V4_LEVEL3_ORDER, TEST_ITEMS_V4_LEVEL3 } from '../../src/config/test-items-v4.js';
import { sourceTestItems } from '../../src/persistence/protected-test-items.js';

// pretest-v4 / posttest-v4 (author decision 2026-11-25): v3's 15 Level 2 items + 5 Level 3 items from v2.
const CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
const form = kind => testFormV4(kind, v1);
const key = i => reservationKey(i.formula, i.variableAssignment);
const truth = i => evaluateFormula(parseFormula(i.formula), i.variableAssignment).correctValue;

test('20 items per form: positions 1-15 are the v3 form unchanged, 16-20 the five Level 3 items in the decided order', () => {
  for (const kind of ['pretest', 'posttest']) {
    const all = form(kind);
    assert.equal(all.length, 20);
    assert.deepEqual(all.slice(0, 10).map(i => [i.formula, i.variableAssignment]), v1[kind].map(i => [i.formula, i.variableAssignment]));
    assert.deepEqual(all.slice(10, 15).map(i => i.itemId), [...TEST_ITEM_V3_ORDER[kind]]);
    for (const i of all.slice(0, 15)) assert.equal(classifyDifficulty(parseFormula(i.formula)).level, 2, `${kind} ${i.formula}`);
    for (const i of all.slice(15)) assert.equal(classifyDifficulty(parseFormula(i.formula)).level, 3, `${kind} ${i.formula}`);
    for (const c of Object.values(CONNECTIVE)) assert.equal(all.filter(i => parseFormula(i.formula).type === c).length, 4, `${kind} ${c}`);
  }
  assert.deepEqual([...TEST_ITEM_V4_LEVEL3_ORDER.pretest], ['neg-t1', 'and-t1', 'or-t1', 'imp-t1', 'iff-t2']);
  assert.deepEqual([...TEST_ITEM_V4_LEVEL3_ORDER.posttest], ['iff-t2', 'or-t1', 'neg-t1', 'imp-t1', 'and-t1']);
});

test('the Level 3 items are the v2 items with their v2 assignments, one per root connective', () => {
  const expected = {
    'neg-t1': ['¬((p∧q)∨r)', [true, true, true], [true, true, false]],
    'and-t1': ['(p↔q)∧r', [false, false, true], [true, true, true]],
    'or-t1': ['(p↔q)∨r', [false, true, true], [false, false, true]],
    'imp-t1': ['(p→q)→r', [true, true, false], [false, true, false]],
    'iff-t2': ['(p↔q)↔r', [false, false, false], [true, true, false]],
  };
  const abc = ([p, q, r]) => ({ p, q, r });
  for (const item of TEST_ITEMS_V4_LEVEL3) {
    const [formula, pre, post] = expected[item.id];
    assert.deepEqual([item.formula, item.pretest, item.posttest], [formula, abc(pre), abc(post)], item.id);
    assert.equal(parseFormula(item.formula).type, CONNECTIVE[item.id.split('-')[0]], item.id);
    assert.equal(item, TEST_ITEMS_V2.find(i => i.id === item.id), 'reused, not copied');
  }
});

test('10 of the 20 answers on each form are true (truth evaluator)', () => {
  for (const kind of ['pretest', 'posttest']) assert.equal(form(kind).filter(truth).length, 10, kind);
});

test('no task twice on a form and no formula-and-assignment pair on both forms (reservation identity)', () => {
  for (const kind of ['pretest', 'posttest']) assert.equal(new Set(form(kind).map(key)).size, 20, kind);
  const pre = new Set(form('pretest').map(key));
  for (const i of form('posttest')) assert.equal(pre.has(key(i)), false, i.formula);
});

test('the Level 3 items are not identical or logically equivalent to any other test item; no Level 2 relation is new', () => {
  const allTests = [...v1.pretest, ...v1.posttest, ...TEST_ITEMS_V2, ...TEST_ITEMS_V3];
  for (const item of TEST_ITEMS_V4_LEVEL3) {
    const ast = parseFormula(item.formula);
    const related = allTests.filter(o => o !== item && o.formula !== item.formula && formulaRelation(ast, parseFormula(o.formula)));
    assert.deepEqual(related.map(o => o.formula), [], item.id);
  }
  // Positions 1-15 are v3 unchanged: any formula-level equivalences among them were already on the v3 forms.
  for (const kind of ['pretest', 'posttest']) {
    const all = form(kind);
    for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) {
      if (formulaRelation(parseFormula(all[i].formula), parseFormula(all[j].formula))) assert.ok(j < 15, `${kind} ${i + 1} ~ ${j + 1} is new in v4`);
    }
  }
});

test('every practice template related to a v4 item is already excluded by C1, and the C1 set covers all 20 items of both forms', () => {
  const excluded = new Set(TEST_OVERLAP_EXCLUDED);
  const protectedKeys = new Set(sourceTestItems().map(key));
  for (const kind of ['pretest', 'posttest']) {
    for (const item of form(kind)) {
      const ast = parseFormula(item.formula);
      for (const t of EXERCISE_TEMPLATES.filter(t => formulaRelation(ast, parseFormula(t.formula)))) assert.ok(excluded.has(t.id), `${item.formula} relates to template ${t.id}`);
      assert.ok(protectedKeys.has(key(item)), `${kind} ${item.position} not in the C1 protected set`);
    }
  }
  assert.equal(sourceTestItems().length, 60, 'v4 adds no new task to the protected set');
});
