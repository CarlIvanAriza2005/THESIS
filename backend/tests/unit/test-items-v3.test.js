import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { reservationKey, variablesOf } from '../../src/domain/logic/reservation-identity.js';
import { formulaRelation } from '../../src/domain/logic/test-overlap.js';
import { EXERCISE_TEMPLATES, TEST_OVERLAP_EXCLUDED } from '../../src/config/exercise-templates.js';
import { TEST_ITEMS_V2 } from '../../src/config/test-items-v2.js';
import { TEST_ITEMS_V3, TEST_ITEM_V3_ORDER } from '../../src/config/test-items-v3.js';

const CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
const form = kind => [...v1[kind], ...TEST_ITEM_V3_ORDER[kind].map(id => {
  const spec = TEST_ITEMS_V3.find(i => i.id === id);
  return { formula: spec.formula, variableAssignment: spec[kind] };
})];
const sub = (node, a) => evaluateFormula(node, Object.fromEntries(variablesOf(node).map(v => [v, a[v]]))).correctValue;
function rootCase(ast, a) {
  if (ast.type === 'negation') return sub(ast.operand, a) ? 'operand-true' : 'operand-false';
  const [l, r] = [sub(ast.left, a), sub(ast.right, a)];
  return { conjunction: l && r ? 'all-true' : 'some-false', disjunction: l || r ? 'some-true' : 'all-false',
    implication: l && !r ? 'counterexample' : 'true-case', biconditional: l === r ? 'match' : 'mismatch' }[ast.type];
}

test('five Level 2 items, one per root connective, each placed once per form at positions 11-15', () => {
  assert.equal(TEST_ITEMS_V3.length, 5);
  for (const item of TEST_ITEMS_V3) {
    const ast = parseFormula(item.formula);
    assert.equal(ast.type, CONNECTIVE[item.id.split('-')[0]], item.id);
    assert.equal(classifyDifficulty(ast).level, 2, item.id);
    assert.deepEqual(variablesOf(ast).sort(), ['p', 'q'], item.id);
  }
  assert.deepEqual([...TEST_ITEM_V3_ORDER.pretest], ['neg-l2', 'and-l2', 'or-l2', 'imp-l2', 'iff-l2']);
  assert.deepEqual([...TEST_ITEM_V3_ORDER.posttest], ['iff-l2', 'or-l2', 'neg-l2', 'imp-l2', 'and-l2']);
});

test('each form: the ten v1 items then the five new ones; 15 distinct Level 2 tasks, three per root connective', () => {
  for (const kind of ['pretest', 'posttest']) {
    const all = form(kind);
    assert.equal(all.length, 15);
    assert.equal(new Set(all.map(i => reservationKey(i.formula, i.variableAssignment))).size, 15, kind);
    for (const i of all) assert.equal(classifyDifficulty(parseFormula(i.formula)).level, 2, `${kind} ${i.formula}`);
    for (const c of Object.values(CONNECTIVE)) assert.equal(all.filter(i => parseFormula(i.formula).type === c).length, 3, `${kind} ${c}`);
  }
});

test('no task is on both forms; each new pair shares formula and root case', () => {
  const preKeys = new Set(form('pretest').map(i => reservationKey(i.formula, i.variableAssignment)));
  for (const i of form('posttest')) assert.ok(!preKeys.has(reservationKey(i.formula, i.variableAssignment)), i.formula);
  for (const item of TEST_ITEMS_V3) {
    const ast = parseFormula(item.formula);
    assert.equal(rootCase(ast, item.pretest), item.rootCase, `${item.id} pretest`);
    assert.equal(rootCase(ast, item.posttest), item.rootCase, `${item.id} posttest`);
  }
});

test('each new formula is equivalent only to existing test items or to templates C1 already excludes', () => {
  const excluded = new Set(TEST_OVERLAP_EXCLUDED);
  const earlier = [...v1.pretest, ...v1.posttest, ...TEST_ITEMS_V2];
  for (const item of TEST_ITEMS_V3) {
    const ast = parseFormula(item.formula);
    const templates = EXERCISE_TEMPLATES.filter(t => formulaRelation(ast, parseFormula(t.formula)));
    for (const t of templates) assert.ok(excluded.has(t.id), `${item.id} would newly exclude template ${t.id}`);
    assert.ok(earlier.some(e => formulaRelation(ast, parseFormula(e.formula))), `${item.id} matches no existing test item`);
  }
});

test('8 of the 15 answers on each form are true', () => {
  for (const kind of ['pretest', 'posttest']) {
    const trueCount = form(kind).filter(i => evaluateFormula(parseFormula(i.formula), i.variableAssignment).correctValue).length;
    assert.equal(trueCount, 8, kind);
  }
});
