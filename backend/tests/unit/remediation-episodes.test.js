import test from 'node:test';
import assert from 'node:assert/strict';
import { stepExposures, itemExposure } from '../../src/domain/diagnostics/misconception-exposure.js';
import { attemptEvidence, deriveRemediationEpisodes } from '../../src/domain/rule-engine/remediation-episodes.js';
import { selectFocusedPractice } from '../../src/domain/logic/focused-practice.js';
import { EXERCISE_TEMPLATES, isPracticeTemplate } from '../../src/config/exercise-templates.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';

const IMP_CX = 'IMP_COUNTEREXAMPLE_ACCEPTED';

test('exposure reports the misconception a wrong answer at each step would reveal', () => {
  assert.deepEqual(stepExposures('¬p', { p: true }).map(s => s.violationIdentifier), ['NEG_TRUE_NOT_INVERTED']);
  assert.deepEqual([...itemExposure('p→q', { p: true, q: false }).final], [IMP_CX]);
  const nor = itemExposure('¬(p∨q)', { p: false, q: false });
  assert.deepEqual([...nor.final], ['NEG_FALSE_NOT_INVERTED']);
  assert.ok(nor.any.has('OR_ALL_FALSE_ACCEPTED') && !nor.final.has('OR_ALL_FALSE_ACCEPTED'));
  // p→p can never present a true antecedent with a false consequent.
  for (const p of [true, false]) assert.equal(itemExposure('p→p', { p }).any.has(IMP_CX), false);
});

test('attempt evidence uses only steps the student answered', () => {
  const steps = [{ operationPath: '/operand', value: 'true' }];
  assert.deepEqual(attemptEvidence('¬(p∨q)', { p: true, q: false }, { finalValue: 'false', intermediateValues: steps }),
    { NEG_TRUE_NOT_INVERTED: 'correct', OR_TRUE_OPERAND_REJECTED: 'correct' });
  assert.deepEqual(attemptEvidence('¬(p∨q)', { p: true, q: false }, { finalValue: 'true', intermediateValues: steps }),
    { NEG_TRUE_NOT_INVERTED: 'violated', OR_TRUE_OPERAND_REJECTED: 'correct' });
  // Inner step unanswered: only the final answer is evidence.
  assert.deepEqual(attemptEvidence('¬(p∨q)', { p: true, q: false }, { finalValue: 'false', intermediateValues: [] }),
    { NEG_TRUE_NOT_INVERTED: 'correct' });
  for (const finalValue of [null, '', 'maybe']) {
    assert.deepEqual(attemptEvidence('p→q', { p: true, q: false }, { finalValue, intermediateValues: [] }), {});
  }
  // ¬¬¬p with p true: the innermost and outer negations negate true values, the middle one a false value.
  // A wrong middle step is a false-negation error only.
  assert.deepEqual(attemptEvidence('¬¬¬p', { p: true }, { finalValue: 'false', intermediateValues: [
    { operationPath: '/operand/operand', value: 'false' }, { operationPath: '/operand', value: 'false' }] }),
  { NEG_TRUE_NOT_INVERTED: 'correct', NEG_FALSE_NOT_INVERTED: 'violated' });
  // Any wrong step outweighs a correct one for the same misconception (innermost wrong, outer right).
  assert.equal(attemptEvidence('¬¬¬p', { p: true }, { finalValue: 'false', intermediateValues: [
    { operationPath: '/operand/operand', value: 'true' }, { operationPath: '/operand', value: 'true' }] }).NEG_TRUE_NOT_INVERTED, 'violated');
});

const persistent = ids => ({ type: 'persistent-misconception', evidence: { repeatedViolations: ids } });
const a = (n, evidence = {}, profile = null) => ({ attemptId: `a${n}`, evidence, profile });

test('an episode opens on persistence and resolves after three consecutive correct attempts', () => {
  const [episode] = deriveRemediationEpisodes([
    a(1, { [IMP_CX]: 'violated' }), a(2, { [IMP_CX]: 'violated' }),
    a(3, { [IMP_CX]: 'violated' }, persistent([IMP_CX])),        // opens; the trigger is not a relapse
    a(4, { [IMP_CX]: 'correct' }), a(5, {}),                       // a neutral attempt doesn't break the streak
    a(6, { [IMP_CX]: 'correct' }), a(7, { [IMP_CX]: 'correct' }),
  ]);
  assert.deepEqual({ status: episode.status, openedAt: episode.openedAt, resolvedAt: episode.resolvedAt, relapses: episode.relapses, version: episode.version },
    { status: 'resolved', openedAt: 'a3', resolvedAt: 'a7', relapses: 0, version: 'remediation-v2' });
});

test('relapses reset the streak and two relapses flag the episode for support', () => {
  const [episode] = deriveRemediationEpisodes([
    a(1, { [IMP_CX]: 'violated' }, persistent([IMP_CX])),
    a(2, { [IMP_CX]: 'correct' }), a(3, { [IMP_CX]: 'correct' }), a(4, { [IMP_CX]: 'violated' }),
    a(5, { [IMP_CX]: 'correct' }), a(6, { [IMP_CX]: 'violated' }), a(7, { [IMP_CX]: 'correct' }),
  ]);
  assert.deepEqual({ status: episode.status, streak: episode.streak, relapses: episode.relapses, escalated: episode.escalated, escalatedAt: episode.escalatedAt },
    { status: 'open', streak: 1, relapses: 2, escalated: true, escalatedAt: 'a6' });
});

test('episodes are per misconception, and a resolved one can reopen', () => {
  const episodes = deriveRemediationEpisodes([
    a(1, { [IMP_CX]: 'violated', IFF_MATCH_REJECTED: 'violated' }, persistent([IMP_CX, 'IFF_MATCH_REJECTED', 'NOT_A_CODE'])),
    a(2, { [IMP_CX]: 'correct' }), a(3, { [IMP_CX]: 'correct' }), a(4, { [IMP_CX]: 'correct' }),
    a(5, { [IMP_CX]: 'violated' }, persistent([IMP_CX])),
  ]);
  assert.deepEqual(episodes.map(e => [e.violationIdentifier, e.status, e.openedAt]),
    [[IMP_CX, 'resolved', 'a1'], ['IFF_MATCH_REJECTED', 'open', 'a1'], [IMP_CX, 'open', 'a5']]);
  assert.throws(() => deriveRemediationEpisodes([{ evidence: {} }]), TypeError);
  assert.deepEqual(deriveRemediationEpisodes([a(1, { [IMP_CX]: 'violated' })]), []);   // no persistence, no episode
});

const item = (id, formula, variableAssignment) => ({ id, formula, variableAssignment, targetConnective: parseFormula(formula).type,
  difficultyLevel: classifyDifficulty(parseFormula(formula)).level });
const catalog = [
  item('e1', 'p→p', { p: true }), item('e2', '(p→q)→p', { p: false, q: true }), item('e3', '(p→q)→p', { p: false, q: false }),
  item('e4', 'p→¬p', { p: true }), item('e5', 'p→(q∧r)', { p: true, q: true, r: false }), item('e6', '¬p∨q', { p: true, q: false }),
];

test('focused practice stays at the current level when it can reveal the misconception', () => {
  const plan = selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 2, catalog });
  assert.equal(plan.level, 2);
  assert.equal(plan.fallback, false);
  assert.ok(plan.exercises.length > 0 && plan.exercises.every(e => e.difficultyLevel === 2));
  // Final-answer items first, then structures interleaved.
  assert.ok(plan.exercises[0].revealsAtFinalAnswer);
  assert.notEqual(plan.exercises.length, 0);
  assert.deepEqual(selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 2, catalog }), plan);
});

test('Level 1 falls back to the nearest level above that can reveal it, and never below', () => {
  const plan = selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 1, catalog });
  assert.deepEqual([plan.level, plan.fallback], [2, true]);
  assert.ok(!plan.exercises.some(e => e.exerciseId === 'e1'));
  const level3 = selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 3, catalog });
  assert.deepEqual([level3.level, level3.exercises.map(e => e.exerciseId)], [3, ['e5']]);
  assert.deepEqual(selectFocusedPractice({ violationIdentifier: 'IFF_MISMATCH_ACCEPTED', currentDifficulty: 1, catalog }),
    { level: null, fallback: false, exercises: [] });
  assert.throws(() => selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 0, catalog }), TypeError);
});

test('items already tried are avoided while fresh ones remain', () => {
  const fresh = selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 2, catalog, avoidExerciseIds: ['e2', 'e3'] });
  assert.deepEqual(fresh.exercises.map(e => e.exerciseId), ['e4']);
  const reused = selectFocusedPractice({ violationIdentifier: IMP_CX, currentDifficulty: 2, catalog, avoidExerciseIds: ['e2', 'e3', 'e4'] });
  assert.ok(reused.exercises.length > 0);
});

test('the five proposed Level 2 templates expose both misconceptions of their connective at the final answer', () => {
  const proposed = EXERCISE_TEMPLATES.filter(t => t.source === 'remediation-proposed');
  assert.deepEqual(proposed.map(t => t.id).sort(), ['and-2e', 'iff-2e', 'imp-2e', 'imp-2f', 'or-2e']);
  const expected = { conjunction: ['AND_ALL_TRUE_REJECTED', 'AND_FALSE_OPERAND_ACCEPTED'], disjunction: ['OR_ALL_FALSE_ACCEPTED', 'OR_TRUE_OPERAND_REJECTED'],
    implication: ['IMP_COUNTEREXAMPLE_ACCEPTED', 'IMP_TRUE_CASE_REJECTED'], biconditional: ['IFF_MATCH_REJECTED', 'IFF_MISMATCH_ACCEPTED'] };
  for (const t of proposed) {
    const ast = parseFormula(t.formula);
    assert.equal(classifyDifficulty(ast).level, 2, t.id);
    assert.ok(isPracticeTemplate(t.id), `${t.id} must not overlap a test item`);
    const names = [...new Set(ast.type === 'negation' ? [] : JSON.stringify(ast).match(/"name":"\w+"/g))].map(s => s.slice(8, -1));
    const finals = new Set();
    const answers = new Set();
    for (let mask = 0; mask < 2 ** names.length; mask++) {
      const assignment = Object.fromEntries(names.map((n, i) => [n, Boolean((mask >> i) & 1)]));
      for (const id of itemExposure(ast, assignment).final) finals.add(id);
      answers.add(JSON.stringify(stepExposures(ast, assignment).find(s => s.path === '/')?.value));
    }
    assert.deepEqual([...finals].sort(), expected[t.connectiveType], t.id);
    assert.equal(answers.size, 2, `${t.id} answers must vary`);
  }
});
