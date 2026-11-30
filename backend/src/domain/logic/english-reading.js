import { validateFormula } from './formula.js';

// An English reading of a formula, for display only (adviser request 2026-11-26). Same AST walk
// as formatFormula, but in words, following ENGLISH.wording in the frontend learning content:
// "not p", "it is not the case that (…)", "… and …", "… or …, or both", "if …, then …",
// "… if and only if …". A binary operand is wrapped in literal parentheses so nested items stay
// unambiguous: (p→q)→r reads "if (if p, then q), then r", never "if if p, then q, then r".
// Truth values are never substituted in: the values are shown on their own line.
const BINARY = Object.freeze({
  conjunction: (left, right) => `${left} and ${right}`,
  disjunction: (left, right) => `${left} or ${right}, or both`,
  implication: (left, right) => `if ${left}, then ${right}`,
  biconditional: (left, right) => `${left} if and only if ${right}`,
});

const isBinary = node => Object.hasOwn(BINARY, node.type);

function render(node) {
  if (node.type === 'variable') return node.name;
  if (node.type === 'negation') {
    if (node.operand.type === 'variable') return `not ${node.operand.name}`;
    return `it is not the case that ${operand(node.operand)}`;
  }
  return BINARY[node.type](operand(node.left), operand(node.right));
}

// A sub-part as it reads inside a larger formula: parenthesised when it is a binary connective.
function operand(node) {
  return isBinary(node) ? `(${render(node)})` : render(node);
}

export function readFormulaInEnglish(ast) {
  validateFormula(ast);
  return render(ast);
}

// A step (sub-formula) reading, parenthesised the way formatFormula parenthesises the step's
// symbols: step "(p ∧ q)" reads "(p and q)".
export function readStepInEnglish(ast) {
  validateFormula(ast);
  return operand(ast);
}
