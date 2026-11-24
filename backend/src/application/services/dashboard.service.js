import { CONNECTIVES } from '../../domain/logic/formula.js';
import { createPretestFocusService } from './pretest-focus.service.js';

// One rule-based next action for the Home dashboard, in priority order. These are
// suggestions and links only and never score anything. Practice itself is locked by the
// server until the pre-test is submitted (app.js PRACTICE_PATHS), so until then the
// pre-test is the next step, even while no pre-test is published.
//   1 an unfinished test                 -> Continue your test
//   2 the pre-test isn't submitted       -> Take the pre-test
//   3 open Study Plan items (if enabled) -> Review your study plan
//   4 a connective not yet mastered      -> Continue / Start practicing (first in course order)
//   5 a post-test exists and isn't taken -> Take the post-test (once all five are mastered)
//   6 otherwise                          -> View your progress
export function nextAction({ activeSessionId, testKinds, submittedKinds, studyPlanOpen, progress }) {
  if (activeSessionId) return { action: 'continue-test', label: 'Continue your test', to: `/tests/sessions/${activeSessionId}` };
  if (!submittedKinds.includes('pretest')) return { action: 'take-pretest', label: 'Take the pre-test', to: '/tests' };
  if (studyPlanOpen > 0) return { action: 'study-plan', label: 'Review your study plan', to: '/study-plan' };
  const row = c => progress.find(r => r.connectiveType === c);
  const unfinished = CONNECTIVES.find(c => row(c)?.hasAttempts && row(c)?.masteryStatus !== 'mastered') ??
    CONNECTIVES.find(c => row(c)?.masteryStatus !== 'mastered');
  if (unfinished) {
    const r = row(unfinished);
    return r?.hasAttempts
      ? { action: 'continue-practice', label: 'Continue practicing', connective: unfinished, to: `/exercises?connective=${unfinished}&level=${r.currentDifficulty}` }
      : { action: 'start-practice', label: 'Start practicing', connective: unfinished, to: `/exercises?connective=${unfinished}` };
  }
  if (testKinds.includes('posttest') && !submittedKinds.includes('posttest')) return { action: 'take-posttest', label: 'Take the post-test', to: '/tests' };
  return { action: 'view-progress', label: 'View your progress', to: '/progress' };
}

export function createDashboardService({ students, testRepository, progressReader, studyPlanService }) {
  const focusService = createPretestFocusService({ testRepository });
  return {
    async summary(studentId) {
      const [profile, activeSessionId, sets, submittedKinds, progress, plan] = await Promise.all([
        students.findProfile(studentId), testRepository.active(studentId), testRepository.list(studentId), testRepository.submittedKinds(studentId),
        progressReader.findForStudent(studentId), studyPlanService.plan(studentId)]);
      const openEpisodes = plan.status === 'available' ? plan.episodes.filter(e => e.status !== 'resolved') : [];
      const needsAttention = [
        ...openEpisodes.map(e => ({ kind: 'study-plan', label: e.title, to: '/study-plan' })),
        ...progress.filter(r => r.hasAttempts && r.masteryStatus !== 'mastered').map(r => ({ kind: 'practice', connective: r.connectiveType,
          label: `Keep practicing ${r.connectiveType}`, accuracy: r.mastery?.accuracy ?? null,
          to: `/exercises?connective=${r.connectiveType}&level=${r.currentDifficulty}` })),
      ];
      // "Where to focus" from the pre-test, shown until the post-test is submitted and never during a test.
      const showFocus = submittedKinds.includes('pretest') && !submittedKinds.includes('posttest') && !activeSessionId;
      return { fullName: profile?.fullName ?? null, practiceOpen: submittedKinds.includes('pretest'),
        focus: showFocus ? (await focusService.focus(studentId)).areas : null,
        nextAction: nextAction({ activeSessionId, testKinds: sets.map(s => s.kind), submittedKinds, studyPlanOpen: openEpisodes.length, progress }),
        summary: { mastered: progress.filter(r => r.masteryStatus === 'mastered').length, total: CONNECTIVES.length,
          practiced: progress.filter(r => r.hasAttempts).length, tests: { pretest: submittedKinds.includes('pretest'), posttest: submittedKinds.includes('posttest') } },
        needsAttention };
    },
  };
}
