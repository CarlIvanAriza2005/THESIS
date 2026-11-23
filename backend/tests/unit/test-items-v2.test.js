import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { itemExposure } from '../../src/domain/diagnostics/misconception-exposure.js';
import { reservationKey, variablesOf } from '../../src/domain/logic/reservation-identity.js';
import { allAssignments } from '../../src/domain/logic/annotation-checks.js';
import { EXERCISE_TEMPLATES } from '../../src/config/exercise-templates.js';
import { TEST_ITEMS_V2, TEST_ITEM_V2_ORDER } from '../../src/config/test-items-v2.js';

const CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
const permutations = l => l.length <= 1 ? [l] : l.flatMap((x, i) => permutations([...l.slice(0, i), ...l.slice(i + 1)]).map(r => [x, ...r]));
const rename = (n, m) => n.type === 'variable' ? { type: 'variable', name: m[n.name] }
  : n.type === 'negation' ? { type: 'negation', operand: rename(n.operand, m) } : { type: n.type, left: rename(n.left, m), right: rename(n.right, m) };
const table = (ast, vars) => allAssignments(vars).map(a => evaluateFormula(ast, a).correctValue).join();
function equivalent(a, b) {
  const [av, bv] = [variablesOf(a), variablesOf(b)];
  if (av.length !== bv.length) return false;
  return permutations(av).some(o => table(rename(b, Object.fromEntries(bv.map((v, i) => [v, o[i]]))), av) === table(a, av));
}
const sub = (node, a) => evaluateFormula(node, Object.fromEntries(variablesOf(node).map(v => [v, a[v]]))).correctValue;
function rootCase(ast, a) {
  if (ast.type === 'negation') return sub(ast.operand, a) ? 'operand-true' : 'operand-false';
  const [l, r] = [sub(ast.left, a), sub(ast.right, a)];
  return { conjunction: l && r ? 'all-true' : 'some-false', disjunction: l || r ? 'some-true' : 'all-false',
    implication: l && !r ? 'counterexample' : 'true-case', biconditional: l === r ? 'match' : 'mismatch' }[ast.type];
}

test('fifteen Level 3 items, three per root connective, each placed once per form', () => {
  assert.equal(TEST_ITEMS_V2.length, 15);
  for (const item of TEST_ITEMS_V2) {
    const ast = parseFormula(item.formula);
    assert.equal(ast.type, CONNECTIVE[item.id.split('-')[0]], item.id);
    assert.equal(classifyDifficulty(ast).level, 3, item.id);
    assert.deepEqual(variablesOf(ast).sort(), ['p', 'q', 'r'], item.id);
  }
  for (const c of Object.keys(CONNECTIVE)) assert.equal(TEST_ITEMS_V2.filter(i => i.id.startsWith(c + '-')).length, 3);
  for (const kind of ['pretest', 'posttest']) assert.deepEqual([...TEST_ITEM_V2_ORDER[kind]].sort(), TEST_ITEMS_V2.map(i => i.id).sort());
});

test('with the v1 items each form has 25 distinct items, five per root connective', () => {
  for (const kind of ['pretest', 'posttest']) {
    const all = [...v1[kind], ...TEST_ITEMS_V2.map(i => ({ formula: i.formula, variableAssignment: i[kind] }))];
    assert.equal(all.length, 25);
    assert.equal(new Set(all.map(i => reservationKey(i.formula, i.variableAssignment))).size, 25);
    for (const c of Object.values(CONNECTIVE)) assert.equal(all.filter(i => parseFormula(i.formula).type === c).length, 5, `${kind} ${c}`);
  }
});

test('pretest and posttest copies share formula and root case but never the task', () => {
  for (const item of TEST_ITEMS_V2) {
    const ast = parseFormula(item.formula);
    assert.notEqual(reservationKey(ast, item.pretest), reservationKey(ast, item.posttest), item.id);
    assert.equal(rootCase(ast, item.pretest), item.rootCase, item.id);
    assert.equal(rootCase(ast, item.posttest), item.rootCase, item.id);
  }
  const preKeys = new Set([...v1.pretest, ...TEST_ITEMS_V2.map(i => ({ formula: i.formula, variableAssignment: i.pretest }))]
    .map(i => reservationKey(i.formula, i.variableAssignment)));
  for (const i of [...v1.posttest, ...TEST_ITEMS_V2.map(t => ({ formula: t.formula, variableAssignment: t.posttest }))]) {
    assert.ok(!preKeys.has(reservationKey(i.formula, i.variableAssignment)), i.formula);
  }
});

test('no new item is equivalent to a template or to another test item, and none is constant', () => {
  const asts = TEST_ITEMS_V2.map(i => [i.id, parseFormula(i.formula)]);
  for (const [id, ast] of asts) {
    const values = table(ast, variablesOf(ast));
    assert.ok(values.includes('true') && values.includes('false'), `${id} is constant`);
    for (const t of EXERCISE_TEMPLATES) assert.ok(!equivalent(ast, parseFormula(t.formula)), `${id} ~ ${t.id}`);
    for (const [other, o] of asts) if (other !== id) assert.ok(!equivalent(ast, o), `${id} ~ ${other}`);
  }
});

test('every new task can expose its root misconception, and answers are balanced', () => {
  for (const kind of ['pretest', 'posttest']) {
    let trueCount = 0;
    for (const item of TEST_ITEMS_V2) {
      const ast = parseFormula(item.formula);
      assert.ok(itemExposure(ast, item[kind]).final.size >= 1, `${item.id} ${kind}`);
      if (evaluateFormula(ast, item[kind]).correctValue) trueCount++;
    }
    assert.ok(trueCount >= 6 && trueCount <= 9, `${kind}: ${trueCount} of 15 true`);
  }
});
