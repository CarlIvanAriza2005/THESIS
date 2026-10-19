import { evaluateFormula } from '../logic/truth-evaluator.js';
import { parseResponse } from './response-parser.js';
import { detectErrorPatterns } from './error-pattern-detector.js';
import { identifyRuleViolation } from './rule-violation-identifier.js';

// Domain-only diagnostic body. The application layer will add attempt/exercise
// IDs, exerciseVersion, and ruleVersion; they are not generated inside domain.
export function assessResponse(formula, variableAssignment, response) {
  const evaluation = evaluateFormula(formula, variableAssignment);
  const parsed = parseResponse(response, evaluation);
  const detected = detectErrorPatterns(parsed, evaluation);
  const evaluated = parsed.responseStatus === 'evaluated';
  return {
    status: detected.status,
    diagnostic: {
      responseStatus: parsed.responseStatus,
      isCorrect: evaluated ? parsed.finalValue === evaluation.correctValue : null,
      correctValue: evaluated ? evaluation.correctValue : null,
      violations: detected.patterns.map(identifyRuleViolation),
    },
  };
}
