import { randomUUID } from 'node:crypto';
import { parseFormula } from '../../domain/logic/formula-parser.js';
import { evaluateFormula } from '../../domain/logic/truth-evaluator.js';
import { parseResponse } from '../../domain/diagnostics/response-parser.js';
import { detectErrorPatterns } from '../../domain/diagnostics/error-pattern-detector.js';
import { identifyRuleViolation } from '../../domain/diagnostics/rule-violation-identifier.js';
import { ApplicationError } from '../errors.js';
import { CONNECTIVES } from '../../domain/logic/formula.js';
import { classifyDifficulty } from '../../domain/rule-engine/difficulty-classifier.js';
import { evaluateMastery } from '../../domain/rule-engine/mastery-rules.js';
import { selectRemediation, selectRemediationProfile } from '../../domain/rule-engine/remediation-rules.js';

// Version identifies this deployed deterministic rule implementation, not client input.
const RULE_VERSION = 'rules-v1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// exerciseReader.findById(id) supplies trusted { id, version, formula, variableAssignment }.
export function createAssessmentService({ exerciseReader, attempts, createAttemptId = randomUUID }) {
  return {
    async submit({ exerciseId, response, studentId }) {
      if (typeof exerciseId !== 'string' || !uuid.test(exerciseId)) {
        throw new ApplicationError(400, 'INVALID_REQUEST', 'exerciseId must be a UUID.');
      }
      const exercise = await exerciseReader.findById(exerciseId.toLowerCase());
      if (!exercise) throw new ApplicationError(404, 'EXERCISE_NOT_FOUND', 'Exercise not found.');
      // Stored-content failures are server errors, not invalid student responses.
      if (typeof exercise.version !== 'string' || !exercise.version.trim()) {
        throw new Error('Stored exercise version is invalid.');
      }
      const ast = parseFormula(exercise.formula);
      const evaluation = evaluateFormula(ast, exercise.variableAssignment);
      let parsed;
      try {
        parsed = parseResponse(response, evaluation);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        throw new ApplicationError(400, 'INVALID_REQUEST', error.message);
      }
      const detected = detectErrorPatterns(parsed, evaluation);
      const evaluated = parsed.responseStatus === 'evaluated';
      const diagnostic = {
        attemptId: createAttemptId(),
        exerciseId: exerciseId.toLowerCase(),
        exerciseVersion: exercise.version,
        responseStatus: parsed.responseStatus,
        isCorrect: evaluated ? parsed.finalValue === evaluation.correctValue : null,
        correctValue: evaluated ? evaluation.correctValue : null,
        ruleVersion: RULE_VERSION,
        violations: detected.patterns.map(identifyRuleViolation),
      };
      if (!attempts) return diagnostic; // Isolated diagnostic harness only; production supplies repositories.
      if (!CONNECTIVES.includes(exercise.targetConnective)) throw new Error('Stored exercise requires an assigned target connective.');
      const difficultyLevel = classifyDifficulty(ast).level;
      if (exercise.difficultyLevel != null && exercise.difficultyLevel !== difficultyLevel) {
        throw new Error('Stored difficulty disagrees with the current classification policy.');
      }
      const saved = await attempts.save({ studentId, response, diagnostic,
        targetConnective: exercise.targetConnective, difficultyLevel,
        updateProgress({ state, history, masteryHistory, isRetry, previouslyMastered }) {
          const consecutiveFailures = diagnostic.isCorrect === null ? state.consecutiveFailures
            : diagnostic.isCorrect ? 0 : state.consecutiveFailures + 1;
          const remediation = selectRemediation({ result: diagnostic, targetConnective: exercise.targetConnective,
            currentDifficulty: state.currentDifficulty, consecutiveFailures, isRetry });
          // The profile is additive evidence; it never alters the selected pathway.
          const profile = selectRemediationProfile({ action: remediation.action, violations: diagnostic.violations,
            history, previouslyMastered });
          return { targetConnective: exercise.targetConnective, difficultyLevel,
            currentDifficulty: remediation.difficulty, consecutiveFailures,
            mastery: evaluateMastery(masteryHistory), remediation: { ...remediation, profile } };
        },
      });
      return {
        attemptId: diagnostic.attemptId, exerciseId: diagnostic.exerciseId,
        exerciseVersion: diagnostic.exerciseVersion, responseStatus: diagnostic.responseStatus,
        isCorrect: diagnostic.isCorrect,
        // Scoring stays on the final value; this flag lets the screen say when a step was still
        // wrong (e.g. a right final value reached by a wrong step), instead of a bare "Correct".
        hasStepErrors: diagnostic.violations.length > 0,
        diagnosticUrl: `/api/v1/attempts/${diagnostic.attemptId}/diagnostics`, submittedAt: saved.submittedAt,
        ...saved.adaptive,
      };
    },
    async retrieve({ attemptId, studentId }) {
      if (!uuid.test(attemptId)) throw new ApplicationError(400, 'INVALID_REQUEST', 'attemptId must be a UUID.');
      const result = await attempts.findDiagnostic(attemptId, studentId);
      if (!result) throw new ApplicationError(404, 'ATTEMPT_NOT_FOUND', 'Attempt not found.');
      return result;
    },
  };
}
