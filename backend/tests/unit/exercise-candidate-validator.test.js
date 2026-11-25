import test from 'node:test';
import assert from 'node:assert/strict';
import { validateExerciseCandidate } from '../../src/domain/logic/exercise-candidate-validator.js';

// The exercise validator stays after the AI exercise generator was removed (author decision
// 2026-11-25): template generation and the author seed script use it. These checks moved here
// from the removed AI exercise tests and now call the validator directly.
const valid = { formula: 'p ∧ q', variableAssignment: { p: true, q: false }, proposedCorrectValue: false };

test('valid Level 2 candidates of three connectives pass independent evaluation', () => {
  for (const [connective, formula, answer] of [['negation', '!(p & q)', true], ['conjunction', 'p & q', false], ['implication', 'p -> q', false]]) {
    assert.equal(validateExerciseCandidate({ ...valid, formula, proposedCorrectValue: answer }, connective, { difficulty: 2 }).validationStatus, 'passed');
  }
});

for (const [label, candidate] of [
  ['malformed formula', { ...valid, formula: 'p ->' }],
  ['missing assignment', { ...valid, variableAssignment: { p: true } }],
  ['extra variable', { ...valid, variableAssignment: { p: true, q: false, r: true } }],
  ['non-Boolean assignment', { ...valid, variableAssignment: { p: 'true', q: false } }],
  ['wrong answer', { ...valid, proposedCorrectValue: true }],
  ['answer coercion', { ...valid, proposedCorrectValue: 'false' }],
  ['forged validation state', { ...valid, validationStatus: 'passed' }],
  ['wrong connective', { formula: '¬p', variableAssignment: { p: true }, proposedCorrectValue: false }],
  ['empty candidate', null],
]) {
  test(`rejects ${label}`, () => {
    const result = validateExerciseCandidate(candidate, 'conjunction');
    assert.equal(result.validationStatus, 'failed');
    assert.equal(result.exercise, null);
    assert.equal(typeof result.evidence.reason, 'string');
  });
}

test('a wrong claimed answer is rejected without repair', () => {
  const bad = { formula: '¬((p -> q) ∨ r)', variableAssignment: { p: true, q: false, r: false }, proposedCorrectValue: false };
  const result = validateExerciseCandidate(bad, 'negation', { difficulty: 2 });
  assert.equal(result.validationStatus, 'failed');
  assert.equal(result.evidence.computedCorrectValue, true);
  assert.equal(result.exercise, null);
  assert.equal(bad.proposedCorrectValue, false);
});

test('parse failures do not fabricate a computed answer', () => {
  const result = validateExerciseCandidate({ ...valid, formula: '(' }, 'conjunction');
  assert.equal(result.evidence.formulaParsed, false);
  assert.equal(Object.hasOwn(result.evidence, 'computedCorrectValue'), false);
});
