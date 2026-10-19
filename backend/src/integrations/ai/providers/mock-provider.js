import { AIProvider } from './provider.js';

const candidates = {
  negation: [{ formula: '¬p', variableAssignment: { p: true }, proposedCorrectValue: false }, { formula: '¬q', variableAssignment: { q: false }, proposedCorrectValue: true }],
  conjunction: [{ formula: 'p ∧ q', variableAssignment: { p: true, q: false }, proposedCorrectValue: false }, { formula: 'a ∧ b', variableAssignment: { a: true, b: true }, proposedCorrectValue: true }],
  disjunction: [{ formula: 'p ∨ q', variableAssignment: { p: false, q: false }, proposedCorrectValue: false }, { formula: 'a ∨ b', variableAssignment: { a: true, b: true }, proposedCorrectValue: true }],
  implication: [{ formula: 'p -> q', variableAssignment: { p: true, q: false }, proposedCorrectValue: false }, { formula: 'a -> b', variableAssignment: { a: false, b: true }, proposedCorrectValue: true }],
  biconditional: [{ formula: 'p <-> q', variableAssignment: { p: true, q: true }, proposedCorrectValue: true }, { formula: 'a <-> b', variableAssignment: { a: true, b: false }, proposedCorrectValue: false }],
};
const rules = {
  NEG: 'Negation reverses its operand\'s truth value.',
  AND: 'Conjunction is true only when both operands are true.',
  OR: 'Inclusive disjunction is true when at least one operand is true.',
  IMP: 'Implication is false only when the antecedent is true and the consequent is false.',
  IFF: 'Biconditional is true when both operands have the same truth value.',
};
function index(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError('variantIndex must be a nonnegative integer.');
  return value % 2;
}

// Stateless and deterministic: identical arguments return identical content.
export class MockAIProvider extends AIProvider {
  async generateFeedbackExplanation({ violation, variantIndex = 0 }) {
    const rule = rules[violation.violationIdentifier.split('_')[0]];
    if (!rule) throw new TypeError('Unsupported violation.');
    const e = violation.evidence;
    const opening = index(variantIndex) === 0 ? 'Review this operation.' : 'Check the truth values at this step.';
    return { explanation: `${opening} ${rule} With operand values ${e.operandValues.join(', ')}, the result is ${e.expectedValue}; your answer was ${e.observedValue}.` };
  }
  async generateExerciseVariant({ connectiveType, variantIndex = 0 }) {
    if (!Object.hasOwn(candidates, connectiveType)) throw new TypeError('Unsupported connective type.');
    return structuredClone(candidates[connectiveType][index(variantIndex)]);
  }
}
