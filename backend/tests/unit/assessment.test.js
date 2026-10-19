import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { assessResponse } from '../../src/domain/diagnostics/assess-response.js';
import { identifyRuleViolation } from '../../src/domain/diagnostics/rule-violation-identifier.js';

const p = { type: 'variable', name: 'p' };
const q = { type: 'variable', name: 'q' };
const binary = type => ({ type, left: p, right: q });
const negation = { type: 'negation', operand: p };
const response = (value, intermediateValues = []) => ({ finalValue: value, intermediateValues });

// Fixed independent truth-table fixtures: TT, TF, FT, FF; negation T, F.
const rows = [
  ['negation', [true], false, 'NEG_TRUE_NOT_INVERTED'],
  ['negation', [false], true, 'NEG_FALSE_NOT_INVERTED'],
  ['conjunction', [true, true], true, 'AND_ALL_TRUE_REJECTED'],
  ['conjunction', [true, false], false, 'AND_FALSE_OPERAND_ACCEPTED'],
  ['conjunction', [false, true], false, 'AND_FALSE_OPERAND_ACCEPTED'],
  ['conjunction', [false, false], false, 'AND_FALSE_OPERAND_ACCEPTED'],
  ['disjunction', [true, true], true, 'OR_TRUE_OPERAND_REJECTED'],
  ['disjunction', [true, false], true, 'OR_TRUE_OPERAND_REJECTED'],
  ['disjunction', [false, true], true, 'OR_TRUE_OPERAND_REJECTED'],
  ['disjunction', [false, false], false, 'OR_ALL_FALSE_ACCEPTED'],
  ['implication', [true, true], true, 'IMP_TRUE_CASE_REJECTED'],
  ['implication', [true, false], false, 'IMP_COUNTEREXAMPLE_ACCEPTED'],
  ['implication', [false, true], true, 'IMP_TRUE_CASE_REJECTED'],
  ['implication', [false, false], true, 'IMP_TRUE_CASE_REJECTED'],
  ['biconditional', [true, true], true, 'IFF_MATCH_REJECTED'],
  ['biconditional', [true, false], false, 'IFF_MISMATCH_ACCEPTED'],
  ['biconditional', [false, true], false, 'IFF_MISMATCH_ACCEPTED'],
  ['biconditional', [false, false], true, 'IFF_MATCH_REJECTED'],
];

for (const [type, operands, expected, violationIdentifier] of rows) {
  const formula = type === 'negation' ? negation : binary(type);
  const assignment = type === 'negation' ? { p: operands[0] } : { p: operands[0], q: operands[1] };
  const label = `${type} ${operands.join(',')}`;
  test(`truth table and correct response: ${label}`, () => {
    assert.equal(evaluateFormula(formula, assignment).correctValue, expected);
    assert.deepEqual(assessResponse(formula, assignment, response(String(expected))), {
      status: 'no violation',
      diagnostic: { responseStatus: 'evaluated', isCorrect: true, correctValue: expected, violations: [] },
    });
  });
  test(`incorrect response: ${label} -> ${violationIdentifier}`, () => {
    const result = assessResponse(formula, assignment, response(String(!expected)));
    assert.equal(result.status, 'violation');
    assert.equal(result.diagnostic.isCorrect, false);
    assert.equal(result.diagnostic.violations.length, 1);
    const violation = result.diagnostic.violations[0];
    assert.equal(violation.violationIdentifier, violationIdentifier);
    assert.deepEqual(violation.evidence, {
      operationPath: '/', subformula: evaluateFormula(formula, assignment).nodes['/'].subformula,
      variableAssignment: assignment, operandValues: operands,
      observedValue: !expected, expectedValue: expected, responseSource: 'finalValue',
    });
  });
}

const compound = { type: 'conjunction', left: negation, right: q };
const assignment = { p: true, q: true }; // (¬p ∧ q) = false

test('wrong compound final without intermediate responses is unsupported', () => {
  assert.deepEqual(assessResponse(compound, assignment, response('true')), {
    status: 'unsupported',
    diagnostic: { responseStatus: 'evaluated', isCorrect: false, correctValue: false, violations: [] },
  });
});

test('explicit correct operand supports diagnosing a compound root', () => {
  const result = assessResponse(compound, assignment, response('true', [
    { operationPath: '/left', value: 'false' },
  ]));
  assert.deepEqual(result.diagnostic.violations.map(v => v.violationIdentifier), ['AND_FALSE_OPERAND_ACCEPTED']);
});

test('an upstream error does not create a second, propagated violation', () => {
  const result = assessResponse(compound, assignment, response('true', [
    { operationPath: '/left', value: 'true' },
  ]));
  assert.equal(result.diagnostic.violations.length, 1);
  assert.equal(result.diagnostic.violations[0].violationIdentifier, 'NEG_TRUE_NOT_INVERTED');
  assert.equal(result.diagnostic.violations[0].evidence.operationPath, '/left');
  assert.equal(result.diagnostic.violations[0].evidence.responseSource, 'intermediateValues');
});

test('correct final answer can still have an observed intermediate violation', () => {
  const result = assessResponse(compound, assignment, response('false', [
    { operationPath: '/left', value: 'true' },
  ]));
  assert.equal(result.diagnostic.isCorrect, true);
  assert.equal(result.diagnostic.violations[0].violationIdentifier, 'NEG_TRUE_NOT_INVERTED');
});

test('missing or unparseable operand does not justify a root diagnosis', () => {
  for (const value of [null, 'unsure']) {
    const result = assessResponse(compound, assignment, response('true', [{ operationPath: '/left', value }]));
    assert.equal(result.status, 'unsupported');
    assert.deepEqual(result.diagnostic.violations, []);
  }
});

test('nested operation paths and complete evidence are stable', () => {
  const formula = { type: 'negation', operand: compound };
  const result = assessResponse(formula, assignment, response('true', [
    { operationPath: '/operand/left', value: 'true' },
  ]));
  assert.equal(result.diagnostic.violations[0].evidence.operationPath, '/operand/left');
  assert.deepEqual(evaluateFormula(formula, assignment).nodes['/'].childPaths, ['/operand']);
});

test('missing and unparseable finals suppress partial diagnosis per contract', () => {
  for (const [value, status] of [[null, 'missing'], ['  ', 'missing'], ['T', 'unparseable'], ['yes', 'unparseable']]) {
    assert.deepEqual(assessResponse(compound, assignment, response(value, [{ operationPath: '/left', value: 'true' }])), {
      status: 'unsupported',
      diagnostic: { responseStatus: status, isCorrect: null, correctValue: null, violations: [] },
    });
  }
});

test('response parser accepts case and whitespace without Boolean coercion', () => {
  assert.equal(assessResponse(negation, { p: true }, response('  FALSE ')).diagnostic.isCorrect, true);
  for (const value of [true, false, 0, {}, undefined]) {
    assert.throws(() => assessResponse(negation, { p: true }, response(value)), TypeError);
  }
});

test('response shape and operation paths are validated', () => {
  const invalid = [
    {}, { finalValue: 'true', intermediateValues: [], isCorrect: true },
    response('true', null),
    response('true', [{ operationPath: '/right', value: 'true' }]), // variable, not operation
    response('true', [{ operationPath: '/absent', value: 'true' }]),
    response('true', [{ operationPath: '/', value: 'true' }]), // root already has finalValue
    response('true', [{ operationPath: '/left', value: 'true' }, { operationPath: '/left', value: 'false' }]),
  ];
  for (const value of invalid) assert.throws(() => assessResponse(compound, assignment, value), TypeError);
});

test('evaluator rejects invalid ASTs and assignments, including skipped operands', () => {
  const cycle = { type: 'negation' };
  cycle.operand = cycle;
  for (const formula of [null, { type: 'xor', left: p, right: q }, { type: 'negation' }, cycle]) {
    assert.throws(() => evaluateFormula(formula, assignment), TypeError);
  }
  for (const values of [{ p: false }, { p: false, q: 1 }, { p: true, q: true, r: true }, Object.create({ p: true, q: true })]) {
    assert.throws(() => evaluateFormula(binary('conjunction'), values), TypeError);
  }
});

test('identifier rejects inconsistent expected truth and returns null for correct evidence', () => {
  const pattern = { connective: 'implication', evidence: { operandValues: [true, false], observedValue: false, expectedValue: false } };
  assert.equal(identifyRuleViolation(pattern), null);
  assert.throws(() => identifyRuleViolation({ ...pattern, evidence: { ...pattern.evidence, expectedValue: true } }), TypeError);
});

test('assessment is deterministic and does not mutate its inputs', () => {
  const input = response('true', [{ operationPath: '/left', value: 'true' }]);
  const before = JSON.stringify({ compound, assignment, input });
  const first = assessResponse(compound, assignment, input);
  const second = assessResponse(compound, assignment, input);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify({ compound, assignment, input }), before);
  first.diagnostic.violations[0].evidence.variableAssignment.p = false;
  assert.equal(assignment.p, true);
});
