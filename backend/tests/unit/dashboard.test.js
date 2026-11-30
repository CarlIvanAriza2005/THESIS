import test from 'node:test';
import assert from 'node:assert/strict';
import { nextAction, createDashboardService } from '../../src/application/services/dashboard.service.js';

const CONNECTIVES = ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional'];
const row = (connectiveType, { hasAttempts = false, mastered = false, level = 2 } = {}) =>
  ({ connectiveType, hasAttempts, masteryStatus: mastered ? 'mastered' : 'not-mastered', currentDifficulty: hasAttempts ? level : null });
const fresh = CONNECTIVES.map(c => row(c));
const base = { activeSessionId: null, testKinds: ['pretest', 'posttest'], submittedKinds: [], studyPlanOpen: 0, progress: fresh };

test('the main action follows the documented priority', () => {
  assert.deepEqual(nextAction({ ...base, activeSessionId: 's1' }), { action: 'continue-test', to: '/tests/sessions/s1' });
  assert.equal(nextAction(base).action, 'take-pretest');
  const afterPre = { ...base, submittedKinds: ['pretest'] };
  assert.equal(nextAction({ ...afterPre, studyPlanOpen: 2 }).action, 'study-plan');
  assert.deepEqual(nextAction(afterPre), { action: 'start-practice', connective: 'negation', to: '/exercises?connective=negation' });
});

test('practice resumes the first attempted, unmastered connective before untouched ones', () => {
  const progress = [row('negation', { hasAttempts: true, mastered: true }), row('conjunction'), row('disjunction', { hasAttempts: true, level: 1 }),
    row('implication'), row('biconditional')];
  assert.deepEqual(nextAction({ ...base, submittedKinds: ['pretest'], progress }),
    { action: 'continue-practice', connective: 'disjunction', to: '/exercises?connective=disjunction&level=1' });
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

test('the dashboard reports whether CTA tasks were submitted, for the step tracker', async () => {
  const deps = submitted => createDashboardService({
    students: { async findProfile() { return { fullName: 'Pat Cruz' }; } },
    testRepository: { async active() { return null; }, async list() { return []; }, async submittedKinds() { return ['pretest', 'posttest']; },
      async pretestFocusResponses() { return null; } },
    progressReader: { async findForStudent() { return fresh; } },
    studyPlanService: { async plan() { return { status: 'disabled' }; } },
    ctaRepository: { async hasSubmission(id) { assert.equal(id, 's1'); return submitted; } },
  });
  assert.equal((await deps(true).summary('s1')).tasksSubmitted, true);
  assert.equal((await deps(false).summary('s1')).tasksSubmitted, false);
  const withoutCta = createDashboardService({ students: { async findProfile() { return null; } },
    testRepository: { async active() { return null; }, async list() { return []; }, async submittedKinds() { return []; } },
    progressReader: { async findForStudent() { return fresh; } }, studyPlanService: { async plan() { return { status: 'disabled' }; } } });
  assert.equal((await withoutCta.summary('s1')).tasksSubmitted, false);
});

test('after the post-test, the CTA tasks are the main action until they are submitted', async () => {
  const allMastered = CONNECTIVES.map(c => row(c, { hasAttempts: true, mastered: true }));
  const afterPost = { ...base, submittedKinds: ['pretest', 'posttest'] };
  assert.deepEqual(nextAction({ ...afterPost, ctaPosttestId: 'p9' }), { action: 'take-cta', to: '/cta/p9' });
  assert.deepEqual(nextAction({ ...afterPost, studyPlanOpen: 2, ctaPosttestId: 'p9' }), { action: 'take-cta', to: '/cta/p9' });
  assert.equal(nextAction({ ...afterPost, activeSessionId: 's1', ctaPosttestId: 'p9' }).action, 'continue-test');
  assert.equal(nextAction({ ...afterPost, progress: allMastered }).action, 'view-progress');
  assert.equal(nextAction({ ...base, submittedKinds: ['pretest'], progress: allMastered }).to, '/tests?start=posttest');

  const service = submitted => createDashboardService({
    students: { async findProfile() { return null; } },
    testRepository: { async active() { return null; }, async list() { return []; }, async submittedKinds() { return ['pretest', 'posttest']; },
      async submittedPosttestId(id) { assert.equal(id, 's1'); return 'p9'; } },
    progressReader: { async findForStudent() { return fresh; } },
    studyPlanService: { async plan() { return { status: 'disabled' }; } },
    ctaRepository: { async hasSubmission() { return submitted; } },
  });
  assert.deepEqual((await service(false).summary('s1')).nextAction, { action: 'take-cta', to: '/cta/p9' });
  assert.notEqual((await service(true).summary('s1')).nextAction.action, 'take-cta');
});
