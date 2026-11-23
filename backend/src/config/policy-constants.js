// Author/adviser-authorized operational policy (current implementation request).
export const MASTERY_THRESHOLD = 0.80;
export const MASTERY_EVIDENCE_WINDOW = 5;
// Adviser-approved, as reported by the author on 2026-10-21. Level 1 is a recovery
// level: its attempts stay in history and remediation but never count as
// mastery evidence. The threshold and window above are unchanged.
export const MASTERY_MIN_DIFFICULTY = 2;
export const MASTERY_RULE_VERSION = 'mastery-v2';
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
// Adviser-approved, as reported by the author on 2026-10-21. Profiles label the evidence behind a
// violation pathway; they do not change the uniform pathway, difficulty, or mastery.
// A violation recurring in this many of the latest scored target attempts
// (MASTERY_EVIDENCE_WINDOW, including the current one) is persistent.
export const PERSISTENT_MISCONCEPTION_MIN_OCCURRENCES = 3;
export const REMEDIATION_PROFILE_VERSION = 'profile-v1';
// remediation-v2 (proposed 2026-10-21). These constants are adviser-approved,
// as reported by the author on 2026-11-23. The level fallback and Study Plan titles
// remain pending (docs/remediation-v2.md). A remediation episode opens when
// profile-v1 marks a violation persistent. It resolves after
// this many consecutive attempts that answer a step exposing that misconception
// correctly, and is flagged for support after this many relapses.
export const REMEDIATION_RESOLVE_STREAK = 3;
export const REMEDIATION_ESCALATE_RELAPSES = 2;
export const REMEDIATION_EPISODE_VERSION = 'remediation-v2';
