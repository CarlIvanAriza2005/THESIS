import { MASTERY_EVIDENCE_WINDOW, MASTERY_THRESHOLD } from '../../config/policy-constants.js';

// One pre-assigned target connective's history, oldest to newest. null denotes
// unscored; callers must not attribute compound attempts by root/violation type.
export function evaluateMastery(attemptHistory) {
  if (!Array.isArray(attemptHistory) || attemptHistory.some(a => !a || ![true, false, null].includes(a.isCorrect))) {
    throw new TypeError('History must contain attempts with Boolean or null isCorrect.');
  }
  const window = attemptHistory.filter(a => a.isCorrect !== null).slice(-MASTERY_EVIDENCE_WINDOW);
  const scoredCount = window.length;
  const correctCount = window.filter(a => a.isCorrect).length;
  const accuracy = scoredCount ? correctCount / scoredCount : null;
  const sufficientEvidence = scoredCount === MASTERY_EVIDENCE_WINDOW;
  const mastered = sufficientEvidence && accuracy >= MASTERY_THRESHOLD;
  return { status: mastered ? 'mastered' : 'not-mastered', mastered, sufficientEvidence, scoredCount, correctCount, accuracy };
}
