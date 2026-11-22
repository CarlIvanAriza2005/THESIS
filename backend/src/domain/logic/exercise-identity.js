import { formatFormula } from './formula.js';

// Notation-insensitive identities over a parsed AST and a complete assignment.
// formulaKey matches the reserved-test convention (JSON of the parsed AST).
// structure renames variables by first occurrence, so p ∧ q, a ∧ b, and q ∧ p
// share one shape. item adds the values in that canonical order, so renamed or
// reordered copies of the same exercise collide.
export function exerciseIdentity(ast, variableAssignment) {
  const names = [];
  function rename(node) {
    if (node.type === 'variable') {
      if (!names.includes(node.name)) names.push(node.name);
      return { type: 'variable', name: `x${names.indexOf(node.name) + 1}` };
    }
    return node.type === 'negation' ? { type: node.type, operand: rename(node.operand) }
      : { type: node.type, left: rename(node.left), right: rename(node.right) };
  }
  const structure = formatFormula(rename(ast));
  // Never coerce: a missing or non-Boolean value would forge a false duplicate match.
  if (!variableAssignment || typeof variableAssignment !== 'object' ||
      names.some(name => typeof variableAssignment[name] !== 'boolean') || Object.keys(variableAssignment).length !== names.length) {
    throw new TypeError('Identity requires exactly one Boolean value per formula variable.');
  }
  const values = names.map(name => variableAssignment[name] ? 'T' : 'F').join('');
  return { formulaKey: JSON.stringify(ast), canonicalFormula: formatFormula(ast), structure, item: `${structure}|${values}` };
}
