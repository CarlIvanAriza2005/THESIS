import { parseFormula } from './formula-parser.js';
import { exerciseIdentity } from './exercise-identity.js';
import { itemExposure } from '../diagnostics/misconception-exposure.js';
import { DIFFICULTY_MAX_LEVEL, REMEDIATION_PRACTICE_COUNT } from '../../config/policy-constants.js';

// PROPOSED, PENDING ADVISER APPROVAL (remediation-v2). Deterministic focused
// practice for one misconception: catalog items that can reveal it, at the
// student's current level, else the nearest level above that has any (Level 1
// can never reveal some misconceptions, e.g. an implication counterexample).
// Items revealing it at the final answer come first; structures are interleaved.
// catalog must already exclude reserved test items (exerciseCatalog.listValidated).
export function selectFocusedPractice({ violationIdentifier, currentDifficulty, catalog, avoidExerciseIds = [],
  limit = REMEDIATION_PRACTICE_COUNT.max }) {
  if (!Number.isInteger(currentDifficulty) || currentDifficulty < 1 || currentDifficulty > DIFFICULTY_MAX_LEVEL) {
    throw new TypeError('currentDifficulty must be Level 1-3.');
  }
  const avoid = new Set(avoidExerciseIds);
  const exposing = catalog.map(e => ({ e, exposure: itemExposure(e.formula, e.variableAssignment) }))
    .filter(x => x.exposure.any.has(violationIdentifier));
  for (let level = currentDifficulty; level <= DIFFICULTY_MAX_LEVEL; level++) {
    const atLevel = exposing.filter(x => x.e.difficultyLevel === level);
    if (!atLevel.length) continue;
    // Prefer items not yet tried in this episode; reuse them only if nothing else exists.
    const fresh = atLevel.filter(x => !avoid.has(x.e.id));
    const pool = (fresh.length ? fresh : atLevel).sort((a, b) =>
      Number(b.exposure.final.has(violationIdentifier)) - Number(a.exposure.final.has(violationIdentifier)) || (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0));
    const groups = new Map();
    for (const x of pool) {
      const key = exerciseIdentity(parseFormula(x.e.formula), x.e.variableAssignment).structure;
      groups.set(key, [...(groups.get(key) ?? []), x]);
    }
    const lists = [...groups.values()];
    const picks = [];
    for (let round = 0; picks.length < limit && lists.some(l => round < l.length); round++) {
      for (const list of lists) if (list[round] && picks.length < limit) picks.push(list[round]);
    }
    return { level, fallback: level !== currentDifficulty, exercises: picks.map(x => ({ exerciseId: x.e.id,
      targetConnective: x.e.targetConnective, difficultyLevel: level, revealsAtFinalAnswer: x.exposure.final.has(violationIdentifier) })) };
  }
  return { level: null, fallback: false, exercises: [] };
}
