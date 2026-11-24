import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeFocus, violationOperation } from '../../src/domain/logic/pretest-focus.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';

const r = (formula, isCorrect, violations = []) => ({ formula, isCorrect, violations });

test('every mistake code maps to its own operation; unknown codes map to none', () => {
  const expected = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };
  for (const id of VIOLATION_IDENTIFIERS) assert.equal(violationOperation(id), expected[id.split('_')[0]], id);
  assert.equal(violationOperation('IMP_SOMETHING_ELSE'), null);
  assert.equal(violationOperation(undefined), null);
});

test('weakest first by share correct, ties in course order; counts by main operation', () => {
  const areas = summarizeFocus([
    r('¬p', false, ['NEG_TRUE_NOT_INVERTED']), r('¬q', true),
    r('p ∧ q', true), r('p ∨ q', true),
    r('p → q', false, ['IMP_COUNTEREXAMPLE_ACCEPTED']), r('q → p', false, ['IMP_TRUE_CASE_REJECTED']),
    r('p ↔ q', true),
    r('¬(p → q)', true),   // main operation: negation
  ]);
  assert.deepEqual(areas.map(a => [a.operation, a.correct, a.total]),
    [['implication', 0, 2], ['negation', 2, 3], ['conjunction', 1, 1], ['disjunction', 1, 1], ['biconditional', 1, 1]]);
});

test('the mistake is the most frequent code for the operation, from any step; ties follow the engine order', () => {
  const areas = summarizeFocus([
    r('p → q', false, ['IMP_COUNTEREXAMPLE_ACCEPTED']), r('q → p', false, ['IMP_TRUE_CASE_REJECTED']),   // tie
    r('¬(p ∧ q)', false, ['AND_FALSE_OPERAND_ACCEPTED']),   // a conjunction slip inside a negation item
    r('p ∧ q', false, ['AND_ALL_TRUE_REJECTED']), r('q ∧ p', false, ['AND_ALL_TRUE_REJECTED']),
    r('p ∨ q', true),
  ]);
  const mistake = Object.fromEntries(areas.map(a => [a.operation, a.mistake]));
  assert.deepEqual(mistake, { implication: 'IMP_TRUE_CASE_REJECTED', conjunction: 'AND_ALL_TRUE_REJECTED', negation: null, disjunction: null });
});

test('only operation, correct, total and mistake leave the summary; unusable items are skipped', () => {
  const areas = summarizeFocus([r('p ∧ q', null, ['AND_ALL_TRUE_REJECTED']), r(null, true), r('not a formula', true), r('p', true)]);
  assert.deepEqual(areas, [{ operation: 'conjunction', correct: 0, total: 1, mistake: 'AND_ALL_TRUE_REJECTED' }]);
  assert.deepEqual(summarizeFocus([]), []);
});
