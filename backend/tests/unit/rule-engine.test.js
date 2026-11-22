import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { evaluateMastery } from '../../src/domain/rule-engine/mastery-rules.js';
import { selectRemediation, selectRemediationProfile } from '../../src/domain/rule-engine/remediation-rules.js';
import { CONNECTIVES } from '../../src/domain/logic/formula.js';

for (const [formula, count, variables, level] of [
  ['p', 0, 1, 1], ['!p', 1, 1, 1], ['p & p', 1, 1, 1],
  ['p & q', 1, 2, 2], ['!!p', 2, 1, 2], ['!!!p', 3, 1, 2],
  ['!!!!p', 4, 1, 3], ['!p & q', 2, 2, 2], ['!p & !q', 3, 2, 2],
  ['!!!p & q', 4, 2, 3], ['p & q | r', 2, 3, 3],
  ['!p & q | r', 3, 3, 3], ['!!p & q | r', 4, 3, 3],
  ['p & q & r & s', 3, 4, 3], ['p & q & r & s & t', 4, 5, 3],
  ['((p & q) | r)', 2, 3, 3],
]) test(`difficulty: ${formula} -> ${level}`, () => {
  const ast = parseFormula(formula), before = structuredClone(ast);
  assert.deepEqual(classifyDifficulty(ast), {
    status: 'classified', level, measures: { connectiveCount: count, distinctVariableCount: variables },
  });
  assert.deepEqual(ast, before);
});

test('all feasible count combinations return a definite level, never unresolved', () => {
  // A binary/unary formula with c connectives has at most c+1 distinct variables.
  for (let count = 0; count <= 20; count++) {
    for (let variables = 1; variables <= count + 1; variables++) {
      let ast = { type: 'variable', name: 'v0' };
      for (let i = 1; i < variables; i++) ast = { type: 'conjunction', left: ast, right: { type: 'variable', name: `v${i}` } };
      for (let i = variables - 1; i < count; i++) ast = { type: 'negation', operand: ast };
      const result = classifyDifficulty(ast);
      assert.equal(result.status, 'classified');
      assert.ok([1, 2, 3].includes(result.level));
      assert.equal(result.level, Math.max(count <= 1 ? 1 : count <= 3 ? 2 : 3, variables === 1 ? 1 : variables === 2 ? 2 : 3));
      assert.equal(Object.hasOwn(result, 'reason'), false);
    }
  }
});

test('parentheses and operator-tree depth do not affect difficulty', () => {
  for (const formula of ['p & q', '((p & q))']) assert.equal(classifyDifficulty(parseFormula(formula)).level, 2);
  assert.deepEqual(classifyDifficulty(parseFormula('(p & q) & (p & q)')),
    classifyDifficulty(parseFormula('((p & q) & p) & q')));
});

test('invalid difficulty inputs fail explicitly', () => {
  assert.throws(() => classifyDifficulty({ type: 'unknown' }), TypeError);
  assert.throws(() => classifyDifficulty(null), TypeError);
  assert.throws(() => classifyDifficulty({ type: 'variable', name: '' }), TypeError);
  const ast = { type: 'negation' }; ast.operand = ast;
  assert.throws(() => classifyDifficulty(ast), TypeError);
});

const history = (values, difficultyLevel = 2) => values.map(isCorrect => ({ isCorrect, difficultyLevel }));
for (const [values, mastered, accuracy] of [
  [[true, true, true, true, false], true, 0.8],
  [[true, true, true, false, false], false, 0.6],
  [[true, true, true, true, true], true, 1],
  [[false, false, false, false, false], false, 0],
  [[true, true, true, true], false, 1],
  [[], false, null],
]) test(`mastery ${JSON.stringify(values)}`, () => {
  const input = history(values), before = structuredClone(input);
  const result = evaluateMastery(input);
  assert.equal(result.mastered, mastered);
  assert.equal(result.accuracy, accuracy);
  assert.deepEqual(input, before);
});
test('mastery uses latest five scored attempts, skipping unscored evidence', () => {
  assert.equal(evaluateMastery(history([false, true, true, null, true, true, false, null])).mastered, true);
  assert.equal(evaluateMastery(history([true, true, true, true, true, false, false])).mastered, false);
  assert.throws(() => evaluateMastery(history(['true'])), TypeError);
});
const mixed = pairs => pairs.map(([isCorrect, difficultyLevel]) => ({ isCorrect, difficultyLevel }));
test('mastery boundary is unchanged for eligible Level 2 and 3 attempts', () => {
  for (const level of [2, 3]) {
    const four = evaluateMastery(history([false, true, true, true, true], level));
    assert.equal(four.mastered, true);
    assert.equal(four.accuracy, 0.8);
    const three = evaluateMastery(history([false, false, true, true, true], level));
    assert.equal(three.mastered, false);
    assert.equal(three.accuracy, 0.6);
  }
  assert.equal(evaluateMastery([]).version, 'mastery-v2');
});
test('Level 1 attempts alone never produce mastery evidence', () => {
  const result = evaluateMastery(history(Array(10).fill(true), 1));
  assert.deepEqual([result.mastered, result.sufficientEvidence, result.scoredCount, result.accuracy], [false, false, 0, null]);
});
test('fewer than five eligible attempts is insufficient even with Level 1 padding', () => {
  const result = evaluateMastery(mixed([[true, 2], [true, 1], [true, 3], [true, 1], [true, 2], [true, 1], [true, 2]]));
  assert.deepEqual([result.mastered, result.sufficientEvidence, result.scoredCount, result.correctCount], [false, false, 4, 4]);
});
test('mixed histories use the latest five eligible attempts, skipping Level 1 and unscored', () => {
  // Eligible sequence: F, T, T, F, T, T, T -> latest five T, F, T, T, T = 0.8.
  const result = evaluateMastery(mixed([[false, 2], [true, 2], [false, 1], [true, 3], [null, 2], [false, 2], [false, 1],
    [true, 2], [true, 3], [false, 1], [true, 2]]));
  assert.deepEqual([result.mastered, result.scoredCount, result.correctCount, result.accuracy], [true, 5, 4, 0.8]);
  // Level 1 failures after a mastered window do not change the outcome.
  const after = evaluateMastery(mixed([...history([true, true, true, true, false]).map(a => [a.isCorrect, 2]), [false, 1], [false, 1]]));
  assert.equal(after.mastered, true);
});
test('mastery rejects attempts without a valid difficulty level', () => {
  for (const difficultyLevel of [undefined, 0, 4, 2.5, '2']) {
    assert.throws(() => evaluateMastery([{ isCorrect: true, difficultyLevel }]), TypeError);
  }
});

const request = { targetConnective: 'conjunction', currentDifficulty: 2, consecutiveFailures: 1, isRetry: false,
  result: { isCorrect: false, violations: [{ violationIdentifier: 'NEG_TRUE_NOT_INVERTED' }] } };
for (const targetConnective of CONNECTIVES) test(`uniform remediation for pre-assigned ${targetConnective}`, () => {
  const input = { ...structuredClone(request), targetConnective }, before = structuredClone(input);
  const result = selectRemediation(input);
  assert.equal(result.action, 'assign-practice');
  assert.equal(result.targetConnective, targetConnective);
  assert.equal(result.difficulty, 2);
  assert.equal(result.generateExplanation, true);
  assert.deepEqual(result.practiceCount, { min: 2, max: 3 });
  assert.deepEqual(input, before);
});
test('drop starts on third failure and never goes below Level 1', () => {
  assert.equal(selectRemediation({ ...request, consecutiveFailures: 2 }).action, 'assign-practice');
  for (const count of [3, 4]) {
    assert.equal(selectRemediation({ ...request, consecutiveFailures: count, currentDifficulty: 3 }).difficulty, 2);
    assert.equal(selectRemediation({ ...request, consecutiveFailures: count }).action, 'drop-difficulty');
    const minimum = selectRemediation({ ...request, consecutiveFailures: count, currentDifficulty: 1 });
    assert.equal(minimum.difficulty, 1);
    assert.equal(minimum.action, 'assign-practice');
  }
});
test('correct retry advances without an invented difficulty promotion', () => {
  const result = selectRemediation({ ...request, isRetry: true, result: { isCorrect: true, violations: [] } });
  assert.equal(result.action, 'advance');
  assert.equal(result.difficulty, request.currentDifficulty);
  assert.equal(result.generateExplanation, false);
  assert.equal(result.practiceCount, null);
});
test('unscored, unsupported, and correct non-retry results need no violation pathway', () => {
  for (const isCorrect of [null, false, true]) {
    assert.equal(selectRemediation({ ...request, result: { isCorrect, violations: [] } }).action, 'no-action');
  }
  assert.throws(() => selectRemediation({ ...request, currentDifficulty: 4 }), TypeError);
  assert.throws(() => selectRemediation({ ...request, targetConnective: 'xor' }), TypeError);
});

const attempt = (isCorrect, ...violationIdentifiers) => ({ isCorrect, violationIdentifiers });
const profileRequest = { action: 'assign-practice', violations: [{ violationIdentifier: 'OR_ALL_FALSE_ACCEPTED' }],
  previouslyMastered: false, history: [attempt(true), attempt(false, 'OR_ALL_FALSE_ACCEPTED')] };
test('profile: first or sporadic violation without prior mastery is introductory', () => {
  const input = structuredClone(profileRequest), before = structuredClone(input);
  const profile = selectRemediationProfile(input);
  assert.equal(profile.type, 'introductory');
  assert.equal(profile.version, 'profile-v1');
  assert.deepEqual(profile.evidence, { windowSize: 2, occurrences: { OR_ALL_FALSE_ACCEPTED: 1 }, previouslyMastered: false });
  assert.deepEqual(input, before);
});
test('profile: violation in three of the latest five scored attempts is persistent', () => {
  const history = [attempt(false, 'OR_ALL_FALSE_ACCEPTED'), attempt(true), attempt(false, 'OR_ALL_FALSE_ACCEPTED'),
    attempt(false, 'OR_TRUE_OPERAND_REJECTED'), attempt(false, 'OR_ALL_FALSE_ACCEPTED')];
  for (const previouslyMastered of [false, true]) {
    const profile = selectRemediationProfile({ ...profileRequest, history, previouslyMastered });
    assert.equal(profile.type, 'persistent-misconception');
    assert.deepEqual(profile.evidence.repeatedViolations, ['OR_ALL_FALSE_ACCEPTED']);
    assert.equal(profile.evidence.occurrences.OR_ALL_FALSE_ACCEPTED, 3);
  }
});
test('profile: two occurrences, or a third outside the latest five, are not persistent', () => {
  const two = [attempt(false, 'OR_ALL_FALSE_ACCEPTED'), attempt(true), attempt(false, 'OR_ALL_FALSE_ACCEPTED')];
  assert.equal(selectRemediationProfile({ ...profileRequest, history: two }).type, 'introductory');
  const aged = [attempt(false, 'OR_ALL_FALSE_ACCEPTED'), attempt(false, 'OR_ALL_FALSE_ACCEPTED'),
    attempt(true), attempt(true), attempt(true), attempt(true), attempt(false, 'OR_ALL_FALSE_ACCEPTED')];
  const profile = selectRemediationProfile({ ...profileRequest, history: aged });
  assert.equal(profile.type, 'introductory');
  assert.equal(profile.evidence.windowSize, 5);
});
test('profile: only violations present in the current attempt can be persistent', () => {
  const history = [attempt(false, 'OR_TRUE_OPERAND_REJECTED'), attempt(false, 'OR_TRUE_OPERAND_REJECTED'),
    attempt(false, 'OR_TRUE_OPERAND_REJECTED'), attempt(false, 'OR_ALL_FALSE_ACCEPTED')];
  assert.equal(selectRemediationProfile({ ...profileRequest, history }).type, 'introductory');
});
test('profile: non-persistent lapse after earlier mastery is a targeted refresher', () => {
  const profile = selectRemediationProfile({ ...profileRequest, previouslyMastered: true });
  assert.equal(profile.type, 'targeted-refresher');
  assert.equal(profile.evidence.previouslyMastered, true);
  assert.equal(Object.hasOwn(profile.evidence, 'repeatedViolations'), false);
});
test('profile applies to violation pathways only and rejects inconsistent input', () => {
  assert.equal(selectRemediationProfile({ ...profileRequest, action: 'drop-difficulty' }).type, 'introductory');
  for (const action of ['no-action', 'advance']) {
    assert.equal(selectRemediationProfile({ ...profileRequest, action, violations: [], history: [attempt(true)] }), null);
  }
  assert.throws(() => selectRemediationProfile({ ...profileRequest, history: [attempt(true)] }), TypeError);
  assert.throws(() => selectRemediationProfile({ ...profileRequest, history: [attempt(false, 'OR_TRUE_OPERAND_REJECTED')] }), TypeError);
  assert.throws(() => selectRemediationProfile({ ...profileRequest, history: [attempt(null)] }), TypeError);
  assert.throws(() => selectRemediationProfile({ ...profileRequest, previouslyMastered: 'no' }), TypeError);
});
test('profiles leave the authorized pathway and mastery unchanged', () => {
  const pathway = selectRemediation({ ...request, consecutiveFailures: 3 });
  assert.equal(selectRemediationProfile({ ...profileRequest, action: pathway.action, violations: request.result.violations,
    history: [attempt(false, 'NEG_TRUE_NOT_INVERTED')] }).type, 'introductory');
  assert.deepEqual(selectRemediation({ ...request, consecutiveFailures: 3 }), pathway);
  const withViolations = [true, true, false, true, true].map(c => ({ ...attempt(c, ...(c ? [] : ['OR_ALL_FALSE_ACCEPTED'])), difficultyLevel: 2 }));
  assert.deepEqual(evaluateMastery(withViolations), evaluateMastery(history([true, true, false, true, true])));
});
