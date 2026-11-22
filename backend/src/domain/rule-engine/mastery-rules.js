import { MASTERY_EVIDENCE_WINDOW, MASTERY_THRESHOLD, MASTERY_MIN_DIFFICULTY, MASTERY_RULE_VERSION, DIFFICULTY_MIN_LEVEL, DIFFICULTY_MAX_LEVEL } from '../../config/policy-constants.js';

// One pre-assigned target connective's history, oldest to newest, each
// { isCorrect, difficultyLevel }. null isCorrect denotes unscored; callers must
// not attribute compound attempts by root/violation type. Only scored attempts
// at MASTERY_MIN_DIFFICULTY or above are eligible evidence.
export function evaluateMastery(attemptHistory) {
  if (!Array.isArray(attemptHistory) || attemptHistory.some(a => !a || ![true, false, null].includes(a.isCorrect) ||
      !Number.isInteger(a.difficultyLevel) || a.difficultyLevel < DIFFICULTY_MIN_LEVEL || a.difficultyLevel > DIFFICULTY_MAX_LEVEL)) {
    throw new TypeError('History must contain attempts with Boolean or null isCorrect and a difficultyLevel of 1-3.');
  }
  const window = attemptHistory.filter(a => a.isCorrect !== null && a.difficultyLevel >= MASTERY_MIN_DIFFICULTY)
    .slice(-MASTERY_EVIDENCE_WINDOW);
  const scoredCount = window.length;
  const correctCount = window.filter(a => a.isCorrect).length;
  const accuracy = scoredCount ? correctCount / scoredCount : null;
  const sufficientEvidence = scoredCount === MASTERY_EVIDENCE_WINDOW;
  const mastered = sufficientEvidence && accuracy >= MASTERY_THRESHOLD;
  return { status: mastered ? 'mastered' : 'not-mastered', mastered, sufficientEvidence, scoredCount, correctCount, accuracy,
    version: MASTERY_RULE_VERSION };
}
