import { parseFormula } from './formula-parser.js';
import { evaluateFormula } from './truth-evaluator.js';
import { CONNECTIVES } from './formula.js';
import { classifyDifficulty } from '../rule-engine/difficulty-classifier.js';
import { DIFFICULTY_BANDS } from '../../config/policy-constants.js';
import { exerciseIdentity } from './exercise-identity.js';

export const MAX_EXERCISE_FORMULA_LENGTH = 256;
export const EXERCISE_VALIDATION_VERSION = 'exercise-validation-v3';

// Provider-independent pure validation. A proposed answer is never authoritative.
// existingExercises: [{ formula, variableAssignment }] already in the catalog,
// fixtures, or reserved for tests. Identity ignores notation and variable names.
export function validateExerciseCandidate(candidate, connectiveType, { difficulty, existingExercises = [] } = {}) {
  if (!CONNECTIVES.includes(connectiveType)) throw new TypeError('Unsupported requested connective.');
  if (difficulty !== undefined && (!Number.isInteger(difficulty) || !Object.hasOwn(DIFFICULTY_BANDS, difficulty))) {
    throw new TypeError('Difficulty must be Level 1, 2, or 3.');
  }
  const evidence = {};
  // code: a stable reason category for reports (the reason text stays human-readable).
  function failed(reason, code) {
    return { validationStatus: 'failed', evidence: { ...evidence, reason, code }, exercise: null };
  }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) ||
      Object.keys(candidate).length !== 3 ||
      !['formula', 'variableAssignment', 'proposedCorrectValue'].every(key => Object.hasOwn(candidate, key)) ||
      typeof candidate.formula !== 'string' || typeof candidate.proposedCorrectValue !== 'boolean') {
    return failed('Candidate must have exactly formula, variableAssignment, and a Boolean proposedCorrectValue.', 'invalid-shape');
  }
  let ast;
  if (!candidate.formula.trim() || candidate.formula.length > MAX_EXERCISE_FORMULA_LENGTH) return failed('Formula must contain 1-256 characters.', 'formula-length');
  try { ast = parseFormula(candidate.formula); evidence.formulaParsed = true; }
  catch { evidence.formulaParsed = false; return failed('Formula could not be parsed.', 'unparseable'); }
  let evaluation;
  try { evaluation = evaluateFormula(ast, candidate.variableAssignment); evidence.assignmentComplete = true; }
  catch { evidence.assignmentComplete = false; return failed('Assignment must provide exactly the formula variables as Boolean values.', 'assignment-mismatch'); }
  evidence.computedCorrectValue = evaluation.correctValue;
  evidence.answerMatches = candidate.proposedCorrectValue === evaluation.correctValue;
  if (!evidence.answerMatches) return failed('Candidate answer disagrees with deterministic evaluation.', 'answer-mismatch');
  // Root matching is a generation-request convention, not mastery attribution.
  if (ast.type !== connectiveType) return failed('Root connective does not match the generation request.', 'wrong-connective');
  evidence.connectiveMatches = true;
  const classification = classifyDifficulty(ast);
  evidence.actualDifficulty = classification.level;
  evidence.measures = classification.measures;
  if (difficulty !== undefined) {
    evidence.difficultyMatches = classification.level === difficulty;
    if (!evidence.difficultyMatches) return failed('Actual difficulty does not match the request.', 'wrong-level');
  }
  const identity = exerciseIdentity(ast, evaluation.variableAssignment);
  evidence.canonicalFormula = identity.canonicalFormula;
  evidence.structure = identity.structure;
  // Fail closed: a malformed existing entry must stop validation, not be skipped.
  if (!Array.isArray(existingExercises)) throw new TypeError('existingExercises must be an array.');
  const existing = existingExercises.map((e, index) => {
    try { return exerciseIdentity(parseFormula(e.formula), e.variableAssignment); }
    catch (error) { throw new TypeError(`Existing exercise ${index} is invalid: ${error.message}`); }
  });
  evidence.duplicateItem = existing.some(e => e.item === identity.item);
  if (evidence.duplicateItem) return failed('Candidate duplicates an existing exercise after notation and variable-name normalization.', 'catalog-duplicate');
  // A new assignment for a known structure is valid but adds no structural diversity.
  evidence.assignmentVariant = existing.some(e => e.structure === identity.structure);
  return { validationStatus: 'passed', evidence, exercise: {
    formula: candidate.formula, variableAssignment: { ...evaluation.variableAssignment },
    correctValue: evaluation.correctValue,
  } };
}
