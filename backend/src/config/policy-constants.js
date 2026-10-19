// Author/adviser-authorized operational policy (current implementation request).
export const MASTERY_THRESHOLD = 0.80;
export const MASTERY_EVIDENCE_WINDOW = 5;
export const DIFFICULTY_MIN_LEVEL = 1;
export const DIFFICULTY_MAX_LEVEL = 3;
export const DIFFICULTY_LEVEL_STEP = 1;
// Each dimension is scored independently; zero-connective atomic formulas
// use the minimum band so every valid AST has a definite level.
export const DIFFICULTY_BANDS = Object.freeze({
  1: Object.freeze({ maxConnectives: 1, maxVariables: 1 }),
  2: Object.freeze({ maxConnectives: 3, maxVariables: 2 }),
  3: Object.freeze({ maxConnectives: Infinity, maxVariables: Infinity }),
});
export const DIFFICULTY_DROP_FAILURE_THRESHOLD = 3;
export const REMEDIATION_PRACTICE_COUNT = Object.freeze({ min: 2, max: 3 });
// PENDING ADVISER APPROVAL (Phase 2). Profiles label the evidence behind a
// violation pathway; they do not change the uniform pathway, difficulty, or mastery.
// A violation recurring in this many of the latest scored target attempts
// (MASTERY_EVIDENCE_WINDOW, including the current one) is persistent.
export const PERSISTENT_MISCONCEPTION_MIN_OCCURRENCES = 3;
export const REMEDIATION_PROFILE_VERSION = 'profile-v1';
