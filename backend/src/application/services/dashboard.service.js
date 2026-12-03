import { CONNECTIVES } from '../../domain/logic/formula.js';
import { createPretestFocusService } from './pretest-focus.service.js';

// One rule-based next action for the Home dashboard, in priority order. These are
// suggestions and links only and never score anything. Codes only: the frontend words them
// (frontend/src/content/learning-content.js NEXT_ACTIONS, DASHBOARD.needsAttention). Practice itself is locked by the
// server until the pre-test is submitted (app.js PRACTICE_PATHS), so until then the
// pre-test is the next step, even while no pre-test is published.
//   1 an unfinished test                 -> Continue your test
//   2 the pre-test isn't submitted       -> Take the pre-test
//   3 open Study Plan items (if enabled) -> Review your study plan
//   4 a connective not yet mastered      -> Continue / Start practicing (first in course order)
//   5 a post-test exists and isn't taken -> Take the post-test (once all five are mastered)
//   With ASSESSMENTS=off, steps 2 and 5 and the CTA are skipped.
//   6 otherwise                          -> View your progress
// ctaPosttestId: the submitted post-test's session while its CTA tasks are not yet submitted.
export function nextAction({ activeSessionId, testKinds, submittedKinds, studyPlanOpen, progress, ctaPosttestId = null, assessments = true }) {
  if (activeSessionId) return { action: 'continue-test', to: `/tests/sessions/${activeSessionId}` };
  if (assessments && !submittedKinds.includes('pretest')) return { action: 'take-pretest', to: '/tests' };
  if (assessments && ctaPosttestId) return { action: 'take-cta', to: `/cta/${ctaPosttestId}` };
  if (studyPlanOpen > 0) return { action: 'study-plan', to: '/study-plan' };
  const row = c => progress.find(r => r.connectiveType === c);
  const unfinished = CONNECTIVES.find(c => row(c)?.hasAttempts && row(c)?.masteryStatus !== 'mastered') ??
    CONNECTIVES.find(c => row(c)?.masteryStatus !== 'mastered');
  if (unfinished) {
    const r = row(unfinished);
    return r?.hasAttempts
      ? { action: 'continue-practice', connective: unfinished, to: `/exercises?connective=${unfinished}&level=${r.currentDifficulty}` }
      : { action: 'start-practice', connective: unfinished, to: `/exercises?connective=${unfinished}` };
  }
  if (assessments && testKinds.includes('posttest') && !submittedKinds.includes('posttest')) return { action: 'take-posttest', to: '/tests?start=posttest' };
  return { action: 'view-progress', to: '/progress' };
}

export function createDashboardService({ students, testRepository, progressReader, studyPlanService, ctaRepository = null, assessments = true }) {
  const focusService = createPretestFocusService({ testRepository });
  return {
    async summary(studentId) {
      const [profile, activeSessionId, sets, submittedKinds, progress, plan] = await Promise.all([
        students.findProfile(studentId), testRepository.active(studentId), testRepository.list(studentId), testRepository.submittedKinds(studentId),
        progressReader.findForStudent(studentId), studyPlanService.plan(studentId)]);
      // Step tracker: whether CTA tasks were submitted (the questionnaire is outside the system).
      const tasksSubmitted = ctaRepository ? await ctaRepository.hasSubmission(studentId) : false;
      const ctaPosttestId = ctaRepository && !tasksSubmitted && submittedKinds.includes('posttest') && testRepository.submittedPosttestId
        ? await testRepository.submittedPosttestId(studentId) : null;
      const openEpisodes = plan.status === 'available' ? plan.episodes.filter(e => e.status !== 'resolved') : [];
      const needsAttention = [
        ...openEpisodes.map(e => ({ kind: 'study-plan', connective: e.connective, violationIdentifier: e.violationIdentifier, to: '/study-plan' })),
        ...progress.filter(r => r.hasAttempts && r.masteryStatus !== 'mastered').map(r => ({ kind: 'practice', connective: r.connectiveType,
          accuracy: r.mastery?.accuracy ?? null,
          to: `/exercises?connective=${r.connectiveType}&level=${r.currentDifficulty}` })),
      ];
      // "Where to focus" from the pre-test, shown until the post-test is submitted and never during a test.
      const showFocus = assessments && submittedKinds.includes('pretest') && !submittedKinds.includes('posttest') && !activeSessionId;
      return { fullName: profile?.fullName ?? null, practiceOpen: !assessments || submittedKinds.includes('pretest'), tasksSubmitted,
        ...(assessments ? {} : { assessmentsOff: true }),
        focus: showFocus ? (await focusService.focus(studentId)).areas : null,
        nextAction: nextAction({ activeSessionId, testKinds: sets.map(s => s.kind), submittedKinds, studyPlanOpen: openEpisodes.length, progress, ctaPosttestId, assessments }),
        summary: { mastered: progress.filter(r => r.masteryStatus === 'mastered').length, total: CONNECTIVES.length,
          practiced: progress.filter(r => r.hasAttempts).length, tests: { pretest: submittedKinds.includes('pretest'), posttest: submittedKinds.includes('posttest') } },
        needsAttention };
    },
  };
}
