import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { readFormulaInEnglish, readStepInEnglish } from '../../src/domain/logic/english-reading.js';
import { testItemView } from '../../src/application/services/test-assessment.service.js';
import { exerciseView } from '../../src/api/routes/exercise.routes.js';

// English reading of a formula (adviser request 2026-11-26): display only.
const read = formula => readFormulaInEnglish(parseFormula(formula));

test('each connective and both negation cases read in English', () => {
  assert.equal(read('p'), 'p');
  assert.equal(read('¬p'), 'not p');
  assert.equal(read('¬(p∧q)'), 'it is not the case that (p and q)');
  assert.equal(read('p∧q'), 'p and q');
  assert.equal(read('p∨q'), 'p or q, or both');
  assert.equal(read('p→q'), 'if p, then q');
  assert.equal(read('p↔q'), 'p if and only if q');
});

test('every published v5 shape reads exactly as specified, with binary operands parenthesised', () => {
  const expected = {
    'p∧q': 'p and q',
    'p -> q': 'if p, then q',
    'p↔q': 'p if and only if q',
    'p ∧ ¬q': 'p and not q',
    'p∨¬q': 'p or not q, or both',
    '¬p→q': 'if not p, then q',
    '¬(p -> q)': 'it is not the case that (if p, then q)',
    '¬(p∧q)': 'it is not the case that (p and q)',
    '(p↔q)∧r': '(p if and only if q) and r',
    '(p↔q)∨r': '(p if and only if q) or r, or both',
    '(p→q)→r': 'if (if p, then q), then r',
    '(p→q)↔r': '(if p, then q) if and only if r',
    '¬((p∧q)∨r)': 'it is not the case that ((p and q) or r, or both)',
  };
  for (const [formula, english] of Object.entries(expected)) assert.equal(read(formula), english, formula);
});

test('all 30 published v5 items read as non-empty English with no doubled connective words', () => {
  const v5 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets-v5.json', import.meta.url), 'utf8'));
  const items = [...v5.pretest, ...v5.posttest];
  assert.equal(items.length, 30);
  for (const item of items) {
    const english = read(item.formula);
    assert.ok(english.trim().length > 0, item.formula);
    assert.doesNotMatch(english, /\b(if|then|and|or|not)\s+\1\b/, `${item.formula}: ${english}`);
    assert.doesNotMatch(english, /\b(true|false)\b/, 'values are never substituted into the reading');
  }
});

test('steps read parenthesised like their symbols, in the test and practice views', () => {
  assert.equal(readStepInEnglish(parseFormula('p∧q')), '(p and q)');
  assert.equal(readStepInEnglish(parseFormula('¬q')), 'not q');
  const view = testItemView({ exerciseId: 'x', formula: '¬((p∧q)∨r)', variableAssignment: { p: true, q: false, r: false } });
  assert.equal(view.english, 'it is not the case that ((p and q) or r, or both)');
  assert.deepEqual(view.intermediateSteps, [
    { operationPath: '/operand/left', formula: '(p ∧ q)', english: '(p and q)' },
    { operationPath: '/operand', formula: '((p ∧ q) ∨ r)', english: '((p and q) or r, or both)' },
  ]);
  const practice = exerciseView({ id: 'e', version: 'v', formula: '(p→q)→r', variableAssignment: { p: true, q: false, r: true }, targetConnective: 'implication' });
  assert.equal(practice.english, 'if (if p, then q), then r');
  assert.deepEqual(practice.intermediateSteps.map(s => s.english), ['(if p, then q)']);
});
