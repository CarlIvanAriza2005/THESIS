import { CONNECTIVES } from '../logic/formula.js';
import { DIFFICULTY_MIN_LEVEL, DIFFICULTY_MAX_LEVEL, DIFFICULTY_LEVEL_STEP, DIFFICULTY_DROP_FAILURE_THRESHOLD, REMEDIATION_PRACTICE_COUNT,
  MASTERY_EVIDENCE_WINDOW, PERSISTENT_MISCONCEPTION_MIN_OCCURRENCES, REMEDIATION_PROFILE_VERSION } from '../../config/policy-constants.js';

const VIOLATION_PATHWAYS = ['assign-practice', 'drop-difficulty'];

// history: the target connective's latest scored attempts, oldest to newest,
// ending with the current attempt; each { isCorrect, violationIdentifiers }.
// previouslyMastered: an earlier adaptive snapshot for this target was mastered.
// Returns null outside a violation pathway. Labels evidence only. No I/O here.
export function selectRemediationProfile({ action, violations, history, previouslyMastered }) {
  if (typeof action !== 'string' || !Array.isArray(violations) || typeof previouslyMastered !== 'boolean' ||
      !Array.isArray(history) || history.some(a => !a || typeof a.isCorrect !== 'boolean' ||
        !Array.isArray(a.violationIdentifiers) || a.violationIdentifiers.some(id => typeof id !== 'string'))) {
    throw new TypeError('Invalid remediation profile input.');
  }
  if (!VIOLATION_PATHWAYS.includes(action)) return null;
  const window = history.slice(-MASTERY_EVIDENCE_WINDOW);
  const current = [...new Set(violations.map(v => v.violationIdentifier))].sort();
  if (!window.length || window.at(-1).isCorrect !== false ||
      current.some(id => !window.at(-1).violationIdentifiers.includes(id))) {
    throw new TypeError('History must end with the current failed attempt.');
  }
  // Each attempt counts at most once per identifier.
  const occurrences = Object.fromEntries(current.map(id => [id,
    window.filter(a => a.violationIdentifiers.includes(id)).length]));
  const repeated = current.filter(id => occurrences[id] >= PERSISTENT_MISCONCEPTION_MIN_OCCURRENCES);
  const evidence = { windowSize: window.length, occurrences, previouslyMastered };
  const type = repeated.length ? 'persistent-misconception' : previouslyMastered ? 'targeted-refresher' : 'introductory';
  return { type, version: REMEDIATION_PROFILE_VERSION, evidence: repeated.length ? { ...evidence, repeatedViolations: repeated } : evidence };
}

// consecutiveFailures includes the current scored failure. 'advance' advances
// the pathway, not an implicitly invented difficulty promotion. No I/O here.
export function selectRemediation({ result, targetConnective, currentDifficulty, consecutiveFailures, isRetry }) {
  if (!CONNECTIVES.includes(targetConnective) || !Number.isInteger(currentDifficulty) ||
      currentDifficulty < DIFFICULTY_MIN_LEVEL || currentDifficulty > DIFFICULTY_MAX_LEVEL ||
      !Number.isSafeInteger(consecutiveFailures) || consecutiveFailures < 0 || typeof isRetry !== 'boolean' ||
      !result || ![true, false, null].includes(result.isCorrect) || !Array.isArray(result.violations)) {
    throw new TypeError('Invalid remediation input.');
  }
  const base = { targetConnective, difficulty: currentDifficulty, generateExplanation: false, practiceCount: null };
  if (result.isCorrect === null) return { ...base, action: 'no-action', reason: 'unscored' };
  if (result.isCorrect) return { ...base, action: isRetry ? 'advance' : 'no-action', reason: isRetry ? 'correct-retry' : 'correct-non-retry' };
  if (!result.violations.length) return { ...base, action: 'no-action', reason: 'unsupported-diagnosis' };
  const drop = consecutiveFailures >= DIFFICULTY_DROP_FAILURE_THRESHOLD && currentDifficulty > DIFFICULTY_MIN_LEVEL;
  return { ...base, action: drop ? 'drop-difficulty' : 'assign-practice',
    difficulty: drop ? currentDifficulty - DIFFICULTY_LEVEL_STEP : currentDifficulty,
    generateExplanation: true, practiceCount: { ...REMEDIATION_PRACTICE_COUNT } };
}
