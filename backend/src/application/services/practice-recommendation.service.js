import { VIOLATION_IDENTIFIERS } from '../../domain/diagnostics/rule-violation-identifier.js';
import { templateAnnotationFor } from '../../domain/logic/template-association.js';
import { REMEDIATION_PRACTICE_COUNT } from '../../config/policy-constants.js';

// Adviser-approved, as reported by the author on 2026-10-21. Off unless
// REMEDIATION_TARGETING=on; render.yaml enables it for the evaluation. Read-only: it
// suggests practice links next to the existing library link and never changes
// grading, mastery, difficulty, failure counts, profiles, or practice counts.
export const TARGETING_VERSION = 'targeting-v1';
const VIOLATION_PATHWAYS = ['assign-practice', 'drop-difficulty'];

export function loadRemediationTargeting(env = process.env) {
  const value = env.REMEDIATION_TARGETING?.trim() || 'off';
  if (!['on', 'off'].includes(value)) throw new Error('REMEDIATION_TARGETING must be on or off.');
  return value === 'on';
}

// Deterministic rule, for one attempt the student owns:
// 1. The attempt took a violation pathway and its stored profile-v1 is
//    persistent-misconception (a violation in at least 3 of the latest 5 scored
//    attempts for the target connective).
// 2. Keep its repeated violation identifiers that the engine defines.
// 3. Candidates: practice catalog exercises (reserved test items are already
//    excluded) for the same target connective at the attempt's current
//    difficulty, explicitly associated with an annotated template whose
//    documented reasoning error produces one of those violations, other than the
//    exercise just attempted.
// 4. Order by template ID then exercise ID, interleave templates, and return at
//    most REMEDIATION_PRACTICE_COUNT.max.
// Anything missing returns status 'fallback' with a reason; the existing library
// link remains the selection mechanism. A match reflects a recorded answer
// pattern, not proof of what the student believes.
export function createPracticeRecommendationService({ enabled = false, assessmentService, exerciseCatalog } = {}) {
  return {
    async recommend({ attemptId, studentId }) {
      if (!enabled) return { status: 'disabled', exercises: [] };
      const attempt = await assessmentService.retrieve({ attemptId, studentId });
      const fallback = reason => ({ attemptId: attempt.attemptId, version: TARGETING_VERSION, status: 'fallback', reason, exercises: [] });
      const remediation = attempt.remediation;
      if (!VIOLATION_PATHWAYS.includes(remediation?.action)) return fallback('no-violation-pathway');
      if (remediation.profile?.type !== 'persistent-misconception') return fallback('insufficient-repeated-evidence');
      const repeated = (remediation.profile.evidence?.repeatedViolations ?? []).filter(id => VIOLATION_IDENTIFIERS.includes(id));
      if (!repeated.length) return fallback('no-known-violation');
      const byTemplate = new Map();
      for (const exercise of await exerciseCatalog.listValidated()) {
        if (exercise.id === attempt.exerciseId || exercise.targetConnective !== attempt.targetConnective ||
            exercise.difficultyLevel !== attempt.currentDifficulty) continue;
        const association = templateAnnotationFor(exercise);
        if (!association?.annotation.expectedViolations.some(id => repeated.includes(id))) continue;
        byTemplate.set(association.templateId, [...(byTemplate.get(association.templateId) ?? []), exercise]);
      }
      const lists = [...byTemplate.entries()].sort(([a], [b]) => a.localeCompare(b))
        .map(([templateId, list]) => list.sort((a, b) => a.id.localeCompare(b.id)).map(e => ({ templateId, exercise: e })));
      const selected = [];
      for (let round = 0; selected.length < REMEDIATION_PRACTICE_COUNT.max && lists.some(l => round < l.length); round++) {
        for (const list of lists) if (list[round] && selected.length < REMEDIATION_PRACTICE_COUNT.max) selected.push(list[round]);
      }
      if (!selected.length) return fallback('no-matching-exercises');
      return { attemptId: attempt.attemptId, version: TARGETING_VERSION, status: 'targeted', reason: 'repeated-violation',
        exercises: selected.map(({ templateId, exercise }) => ({ exerciseId: exercise.id, templateId,
          targetConnective: exercise.targetConnective, difficultyLevel: exercise.difficultyLevel })) };
    },
  };
}
