import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudyPlanService, loadStudyPlan } from '../../src/application/services/study-plan.service.js';
import { MISCONCEPTION_TITLES } from '../../src/config/misconception-titles.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';
import { reviewedFeedback } from '../../src/config/reviewed-feedback.js';

const CX = 'IMP_COUNTEREXAMPLE_ACCEPTED';
const persistent = { type: 'persistent-misconception', evidence: { repeatedViolations: [CX] } };
// (p→q)→p with p=F, q=T: the root is a counterexample; answering it true reveals the misconception.
const wrong = (id, profile = null) => ({ attemptId: id, exerciseId: 'x1', formula: '(p→q)→p', variableAssignment: { p: false, q: true },
  response: { finalValue: 'true', intermediateValues: [{ operationPath: '/left', value: 'true' }] }, profile });
const right = id => ({ ...wrong(id), response: { finalValue: 'false', intermediateValues: [{ operationPath: '/left', value: 'true' }] } });
const catalog = [
  { id: 'c1', formula: 'p→¬p', variableAssignment: { p: true }, targetConnective: 'implication', difficultyLevel: 2 },
  { id: 'c2', formula: 'p→(q∧r)', variableAssignment: { p: true, q: true, r: false }, targetConnective: 'implication', difficultyLevel: 3 },
];
function service(history, { enabled = true, level = 2 } = {}) {
  const reads = [];
  return { reads, svc: createStudyPlanService({ enabled,
    attempts: { async historyForRemediation(id) { reads.push(['history', id]); return history; } },
    progressReader: { async findForStudent() { reads.push(['progress']); return [{ connectiveType: 'implication', currentDifficulty: level }]; } },
    exerciseCatalog: { async listValidated() { reads.push(['catalog']); return catalog; } } }) };
}

test('the study plan flag defaults to off and fails on invalid values', () => {
  assert.equal(loadStudyPlan({}), false);
  assert.equal(loadStudyPlan({ STUDY_PLAN: ' on ' }), true);
  for (const bad of ['true', 'ON', '1']) assert.throws(() => loadStudyPlan({ STUDY_PLAN: bad }), /STUDY_PLAN must be on or off/);
});

test('disabled returns nothing and reads nothing', async () => {
  const { svc, reads } = service([wrong('a1')], { enabled: false });
  assert.deepEqual(await svc.plan('s1'), { status: 'disabled', episodes: [] });
  assert.deepEqual(reads, []);
});

test('an open episode carries a title, the reviewed correction text, progress, and focused practice', async () => {
  const { svc, reads } = service([wrong('a1'), wrong('a2'), right('a3'), wrong('a4', persistent), right('a5')]);
  const plan = await svc.plan('s1');
  assert.equal(plan.status, 'available');
  assert.equal(plan.version, 'remediation-v2');
  const [episode] = plan.episodes;
  assert.deepEqual({ v: episode.violationIdentifier, title: episode.title, connective: episode.connective, status: episode.status, streak: episode.streak, required: episode.required },
    { v: CX, title: 'When an implication is false', connective: 'implication', status: 'open', streak: 1, required: 3 });
  assert.equal(episode.reviewCard, reviewedFeedback[CX]);
  assert.deepEqual(episode.focusedPractice, { level: 2, fallback: false,
    exercises: [{ exerciseId: 'c1', targetConnective: 'implication', difficultyLevel: 2, revealsAtFinalAnswer: true }] });
  assert.deepEqual(reads.map(r => r[0]), ['history', 'progress', 'catalog']);
  // The response never contains formulas, assignments, or answers.
  assert.equal(/formula|variableAssignment|correctValue/.test(JSON.stringify(plan)), false);
});

test('a resolved episode has no card or practice, and nothing extra is read', async () => {
  const { svc, reads } = service([wrong('a1', persistent), right('a2'), right('a3'), right('a4')]);
  const plan = await svc.plan('s1');
  assert.deepEqual(plan.episodes.map(e => [e.status, Object.hasOwn(e, 'focusedPractice')]), [['resolved', false]]);
  assert.deepEqual(reads.map(r => r[0]), ['history']);
});

test('a student at Level 1 gets focused practice from the nearest level above, flagged as a fallback', async () => {
  const { svc } = service([wrong('a1', persistent)], { level: 1 });
  const { focusedPractice } = (await svc.plan('s1')).episodes[0];
  assert.deepEqual([focusedPractice.level, focusedPractice.fallback], [2, true]);
});

test('every misconception type has a title and author-reviewed correction text', () => {
  for (const id of VIOLATION_IDENTIFIERS) {
    assert.ok(MISCONCEPTION_TITLES[id], id);
    assert.ok(reviewedFeedback[id], id);
    assert.doesNotMatch(MISCONCEPTION_TITLES[id], /you (think|believe)|misconception/i);
  }
});
