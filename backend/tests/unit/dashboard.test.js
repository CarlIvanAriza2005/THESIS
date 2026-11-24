import test from 'node:test';
import assert from 'node:assert/strict';
import { nextAction } from '../../src/application/services/dashboard.service.js';

const CONNECTIVES = ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional'];
const row = (connectiveType, { hasAttempts = false, mastered = false, level = 2 } = {}) =>
  ({ connectiveType, hasAttempts, masteryStatus: mastered ? 'mastered' : 'not-mastered', currentDifficulty: hasAttempts ? level : null });
const fresh = CONNECTIVES.map(c => row(c));
const base = { activeSessionId: null, testKinds: ['pretest', 'posttest'], submittedKinds: [], studyPlanOpen: 0, progress: fresh };

test('the main action follows the documented priority', () => {
  assert.deepEqual(nextAction({ ...base, activeSessionId: 's1' }), { action: 'continue-test', label: 'Continue your test', to: '/tests/sessions/s1' });
  assert.equal(nextAction(base).action, 'take-pretest');
  const afterPre = { ...base, submittedKinds: ['pretest'] };
  assert.equal(nextAction({ ...afterPre, studyPlanOpen: 2 }).action, 'study-plan');
  assert.deepEqual(nextAction(afterPre), { action: 'start-practice', label: 'Start practicing', connective: 'negation', to: '/exercises?connective=negation' });
});

test('practice resumes the first attempted, unmastered connective before untouched ones', () => {
  const progress = [row('negation', { hasAttempts: true, mastered: true }), row('conjunction'), row('disjunction', { hasAttempts: true, level: 1 }),
    row('implication'), row('biconditional')];
  assert.deepEqual(nextAction({ ...base, submittedKinds: ['pretest'], progress }),
    { action: 'continue-practice', label: 'Continue practicing', connective: 'disjunction', to: '/exercises?connective=disjunction&level=1' });
});

test('the post-test is suggested only once all five connectives are mastered', () => {
  const allMastered = CONNECTIVES.map(c => row(c, { hasAttempts: true, mastered: true }));
  assert.equal(nextAction({ ...base, submittedKinds: ['pretest'], progress: allMastered }).action, 'take-posttest');
  assert.equal(nextAction({ ...base, submittedKinds: ['pretest', 'posttest'], progress: allMastered }).action, 'view-progress');
  // Practice is locked until a pre-test is submitted, so even without published test sets
  // the pre-test is the next step; after it, practice and progress are the suggestions.
  assert.equal(nextAction({ ...base, testKinds: [], progress: allMastered }).action, 'take-pretest');
  assert.equal(nextAction({ ...base, testKinds: [] }).action, 'take-pretest');
  assert.equal(nextAction({ ...base, testKinds: [], submittedKinds: ['pretest'] }).action, 'start-practice');
  assert.equal(nextAction({ ...base, testKinds: [], submittedKinds: ['pretest'], progress: allMastered }).action, 'view-progress');
});
