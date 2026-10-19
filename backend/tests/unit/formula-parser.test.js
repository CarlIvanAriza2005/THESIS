import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { formatFormula, validateFormula } from '../../src/domain/logic/formula.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { assessResponse } from '../../src/domain/diagnostics/assess-response.js';

const v = name => ({ type: 'variable', name });
const n = operand => ({ type: 'negation', operand });
const b = (type, left, right) => ({ type, left, right });
const p = v('p'), q = v('q'), r = v('r');

const valid = [
  ['p', p], [' Proposition_12 ', v('Proposition_12')],
  ['¬p', n(p)], ['!p', n(p)], ['¬!p', n(n(p))],
  ['p ∧ q', b('conjunction', p, q)], ['p & q', b('conjunction', p, q)],
  ['p ∨ q', b('disjunction', p, q)], ['p | q', b('disjunction', p, q)],
  ['p → q', b('implication', p, q)], ['p -> q', b('implication', p, q)],
  ['p ↔ q', b('biconditional', p, q)], ['p <-> q', b('biconditional', p, q)],
  ['p ∧ ¬q', b('conjunction', p, n(q))],
  ['p -> (q ∧ r)', b('implication', p, b('conjunction', q, r))],
  ['p ∨ q ∧ r', b('disjunction', p, b('conjunction', q, r))],
  ['p → q ∨ r', b('implication', p, b('disjunction', q, r))],
  ['p ↔ q → r', b('biconditional', p, b('implication', q, r))],
  ['p → q → r', b('implication', p, b('implication', q, r))],
  ['p ↔ q ↔ r', b('biconditional', b('biconditional', p, q), r)],
  ['p & q & r', b('conjunction', b('conjunction', p, q), r)],
  ['p | q | r', b('disjunction', b('disjunction', p, q), r)],
  ['(p -> q) -> r', b('implication', b('implication', p, q), r)],
  ['(p ∨ q) ∧ r', b('conjunction', b('disjunction', p, q), r)],
  ['¬(p ↔ q)', n(b('biconditional', p, q))],
  [' ((p))\n->\t!q ', b('implication', p, n(q))],
  ['¬p ∧ q ∨ r → s ↔ t', b('biconditional', b('implication', b('disjunction', b('conjunction', n(p), q), r), v('s')), v('t'))],
];

for (const [text, expected] of valid) {
  test(`parse ${JSON.stringify(text)}`, () => {
    const ast = parseFormula(text);
    assert.deepEqual(ast, expected);
    assert.doesNotThrow(() => validateFormula(ast));
    assert.deepEqual(parseFormula(formatFormula(ast)), expected);
  });
}

for (const text of ['', '  \n ', '(', ')', '()', '(p', 'p)', '(p))', '((p)',
  'p ∧', '-> p', '¬', 'p q', 'p(q)', 'p & | q', 'p && q', 'p || q',
  'p XOR q', 'p + q', 'p - > q', 'p < - > q', 'p -> -> q', 'p <->',
  'p -> (q ∧)', 'p ∧ q garbage', 'p ∧ q @', '1', '_p', 'p;process.exit()']) {
  test(`reject malformed ${JSON.stringify(text)}`, () => {
    assert.throws(() => parseFormula(text), error =>
      error instanceof SyntaxError && Number.isInteger(error.position) && /position \d+/.test(error.message));
  });
}

test('non-string inputs are rejected without coercion', () => {
  for (const input of [null, undefined, 1, true, {}, ['p']]) {
    assert.throws(() => parseFormula(input), TypeError);
  }
});

test('error positions identify invalid tokens and missing operands', () => {
  assert.throws(() => parseFormula('p @ q'), error => error.position === 3 && /Invalid token/.test(error.message));
  assert.throws(() => parseFormula('p ->'), error => error.position === 5 && /Expected/.test(error.message));
});

test('parsed formula evaluates and supplies stable diagnostic paths', () => {
  const ast = parseFormula('p ∧ ¬q');
  assert.equal(evaluateFormula(ast, { p: true, q: true }).correctValue, false);
  const result = assessResponse(ast, { p: true, q: true }, {
    finalValue: 'true', intermediateValues: [{ operationPath: '/right', value: 'true' }],
  });
  assert.equal(result.diagnostic.violations.length, 1);
  assert.equal(result.diagnostic.violations[0].violationIdentifier, 'NEG_TRUE_NOT_INVERTED');
  assert.equal(result.diagnostic.violations[0].evidence.operationPath, '/right');
});

test('parentheses change evaluation and implication is right associative', () => {
  const assignment = { p: false, q: true, r: false };
  assert.equal(evaluateFormula(parseFormula('p -> q -> r'), assignment).correctValue, true);
  assert.equal(evaluateFormula(parseFormula('(p -> q) -> r'), assignment).correctValue, false);
});
