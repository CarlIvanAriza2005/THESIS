import { attemptEvidence, deriveRemediationEpisodes } from '../../domain/rule-engine/remediation-episodes.js';
import { selectFocusedPractice } from '../../domain/logic/focused-practice.js';
import { MISCONCEPTION_TITLES } from '../../config/misconception-titles.js';
import { reviewedFeedback } from '../../config/reviewed-feedback.js';
import { REMEDIATION_EPISODE_VERSION } from '../../config/policy-constants.js';

// PROPOSED, PENDING ADVISER APPROVAL (remediation-v2). Off unless STUDY_PLAN=on.
// Read-only: derives episodes from the student's own stored attempts on each
// request and never changes grading, mastery, difficulty, profiles, or targeting.
export function loadStudyPlan(env = process.env) {
  const value = env.STUDY_PLAN?.trim() || 'off';
  if (!['on', 'off'].includes(value)) throw new Error('STUDY_PLAN must be on or off.');
  return value === 'on';
}

const CONNECTIVE_OF = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };

export function createStudyPlanService({ enabled = false, attempts, progressReader, exerciseCatalog } = {}) {
  return {
    async plan(studentId) {
      if (!enabled) return { status: 'disabled', episodes: [] };
      const history = await attempts.historyForRemediation(studentId);
      const sequence = history.map(h => ({ attemptId: h.attemptId, profile: h.profile,
        evidence: attemptEvidence(h.formula, h.variableAssignment, h.response) }));
      const episodes = deriveRemediationEpisodes(sequence);
      const active = episodes.filter(e => e.status !== 'resolved');
      const [progress, catalog] = active.length
        ? await Promise.all([progressReader.findForStudent(studentId), exerciseCatalog.listValidated()]) : [[], []];
      const level = Object.fromEntries(progress.map(r => [r.connectiveType, r.currentDifficulty]));
      const position = new Map(history.map((h, i) => [h.attemptId, i]));
      return { status: 'available', version: REMEDIATION_EPISODE_VERSION, episodes: episodes.map(e => {
        const connective = CONNECTIVE_OF[e.violationIdentifier.split('_')[0]];
        const base = { violationIdentifier: e.violationIdentifier, title: MISCONCEPTION_TITLES[e.violationIdentifier], connective,
          status: e.status === 'resolved' ? 'resolved' : e.escalated ? 'needs-support' : 'open',
          streak: e.streak, required: e.required, relapses: e.relapses };
        if (e.status === 'resolved') return base;
        // Exercises tried since the episode opened are avoided while fresh ones remain.
        const tried = history.slice(position.get(e.openedAt) + 1).map(h => h.exerciseId);
        return { ...base, reviewCard: reviewedFeedback[e.violationIdentifier] ?? null,
          focusedPractice: selectFocusedPractice({ violationIdentifier: e.violationIdentifier,
            currentDifficulty: level[connective] ?? 1, catalog, avoidExerciseIds: tried }) };
      }) };
    },
  };
}
