import { evaluateConnective } from '../logic/truth-evaluator.js';

const identifiers = Object.freeze({
  negation: ['NEG_TRUE_NOT_INVERTED', 'NEG_FALSE_NOT_INVERTED'],
  conjunction: ['AND_ALL_TRUE_REJECTED', 'AND_FALSE_OPERAND_ACCEPTED'],
  disjunction: ['OR_TRUE_OPERAND_REJECTED', 'OR_ALL_FALSE_ACCEPTED'],
  implication: ['IMP_TRUE_CASE_REJECTED', 'IMP_COUNTEREXAMPLE_ACCEPTED'],
  biconditional: ['IFF_MATCH_REJECTED', 'IFF_MISMATCH_ACCEPTED'],
});

export const VIOLATION_IDENTIFIERS = Object.freeze(Object.values(identifiers).flat());

// A truth-table mapping, not a persistent-misconception or remediation decision.
// Evidence support is established by detectErrorPatterns before calling this.
export function identifyRuleViolation({ connective, evidence }) {
  const expected = evaluateConnective(connective, evidence.operandValues);
  if (typeof evidence.observedValue !== 'boolean' || evidence.expectedValue !== expected) {
    throw new TypeError('Evidence disagrees with independent truth evaluation.');
  }
  if (evidence.observedValue === expected) return null;
  const index = connective === 'negation' ? (evidence.operandValues[0] ? 0 : 1) : (expected ? 0 : 1);
  return { violationIdentifier: identifiers[connective][index], evidence };
}
