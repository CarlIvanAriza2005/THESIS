import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIExerciseService } from '../../src/application/services/ai-exercise.service.js';
import { validateExerciseCandidate } from '../../src/domain/logic/exercise-candidate-validator.js';

const candidate = { formula: 'p & q', variableAssignment: { p: true, q: false }, proposedCorrectValue: false };
const reviewed = { id: 'reviewed', version: 'v1', formula: 'a & b', variableAssignment: { a: true, b: true },
  correctValue: true, targetConnective: 'conjunction', difficultyLevel: 2 };
const catalog = { async listValidated() { return [reviewed]; } };
const request = { connectiveType: 'conjunction', difficulty: 2 };
test('valid candidate passes independent evaluation, difficulty, and catalog checks', async () => {
  const service = createAIExerciseService({ exerciseCatalog: catalog, provider: { async generateExerciseVariant() { return candidate; } } });
  const { result } = await service.generate(request);
  assert.equal(result.validationStatus, 'passed');
  assert.equal(result.source, 'generated');
  assert.equal(result.exercise.correctValue, false);
  assert.equal(result.validation.evidence.actualDifficulty, 2);
});
for (const [name, bad, reason] of [
  ['wrong answer', { ...candidate, proposedCorrectValue: true }, /disagrees/],
  ['wrong connective', { ...candidate, formula: 'p | q', proposedCorrectValue: true }, /Root connective/],
  ['wrong difficulty', { formula: 'p & p', variableAssignment: { p: true }, proposedCorrectValue: true }, /difficulty/],
  ['duplicate', { formula: reviewed.formula, variableAssignment: reviewed.variableAssignment, proposedCorrectValue: true }, /duplicates/],
  ['parse failure', { ...candidate, formula: '(' }, /parsed/],
  ['assignment mismatch', { ...candidate, variableAssignment: { p: true } }, /Assignment/],
  ['oversized formula', { ...candidate, formula: 'p'.repeat(257) }, /256/],
  ['forged approval', { ...candidate, validationStatus: 'passed' }, /exactly/],
]) test(`reject ${name} and reuse independently verified fallback`, async () => {
  const before = structuredClone(bad);
  const { result } = await createAIExerciseService({ exerciseCatalog: catalog,
    provider: { async generateExerciseVariant() { return bad; } } }).generate(request);
  assert.equal(result.validationStatus, 'failed');
  assert.match(result.validation.evidence.reason, reason);
  assert.equal(result.source, 'fallback');
  assert.equal(result.exercise.exerciseId, 'reviewed');
  assert.deepEqual(bad, before);
});
test('invalid fallback is never reused and absent catalog fails closed', async () => {
  const provider = { async generateExerciseVariant() { throw new Error('offline'); } };
  const service = createAIExerciseService({ provider, exerciseCatalog: { async listValidated() { return [{ ...reviewed, correctValue: false }]; } } });
  assert.equal((await service.generate(request)).result.exercise, null);
  assert.equal((await createAIExerciseService({ provider }).generate(request)).result.source, 'unavailable');
});
test('timeout reuses validated fallback within the service deadline', async () => {
  const start = performance.now();
  const { result } = await createAIExerciseService({ timeoutMs: 30, exerciseCatalog: catalog,
    provider: { generateExerciseVariant() { return new Promise(() => {}); } } }).generate(request);
  assert.equal(result.source, 'fallback');
  assert.ok(performance.now() - start < 1000);
});
test('all three requested Level 2 connective candidates independently pass', () => {
  for (const [connective, formula, answer] of [['negation', '!(p & q)', true], ['conjunction', 'p & q', false], ['implication', 'p -> q', false]]) {
    assert.equal(validateExerciseCandidate({ ...candidate, formula, proposedCorrectValue: answer }, connective, { difficulty: 2 }).validationStatus, 'passed');
  }
});

test('unloaded seeded formulas are still rejected as duplicates', async () => {
  const { result } = await createAIExerciseService({ exerciseCatalog: { async listValidated() { return []; } },
    provider: { async generateExerciseVariant() { return { ...candidate, formula: 'p -> q' }; } },
  }).generate({ connectiveType: 'implication', difficulty: 2 });
  assert.equal(result.validationStatus, 'failed');
  assert.equal(result.validation.evidence.duplicateFormula, true);
  assert.equal(result.exercise, null);
});

test('captured real negation with wrong claimed answer is rejected without repair', () => {
  const bad = { formula: '¬((p -> q) ∨ r)', variableAssignment: { p: true, q: false, r: false }, proposedCorrectValue: false };
  const result = validateExerciseCandidate(bad, 'negation', { difficulty: 2 });
  assert.equal(result.validationStatus, 'failed');
  assert.equal(result.evidence.computedCorrectValue, true);
  assert.equal(result.exercise, null);
  assert.equal(bad.proposedCorrectValue, false);
});
