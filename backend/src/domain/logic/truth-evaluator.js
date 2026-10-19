import { childPath, formatFormula, validateFormula } from './formula.js';

export function evaluateConnective(connective, operands) {
  const arity = connective === 'negation' ? 1 : 2;
  if (!Array.isArray(operands) || operands.length !== arity ||
      operands.some(value => typeof value !== 'boolean')) {
    throw new TypeError('Operands must be booleans with the correct arity.');
  }
  const [p, q] = operands;
  switch (connective) {
    case 'negation': return !p;
    case 'conjunction': return p && q;
    case 'disjunction': return p || q;
    case 'implication': return !p || q;
    case 'biconditional': return p === q;
    default: throw new TypeError('Unsupported connective.');
  }
}

// Returns an independently evaluated node trace, including known variable leaves.
export function evaluateFormula(formula, variableAssignment) {
  validateFormula(formula);
  if (!variableAssignment || typeof variableAssignment !== 'object' || Array.isArray(variableAssignment)) {
    throw new TypeError('Variable assignment must be an object.');
  }
  const nodes = {};
  const usedVariables = new Set();
  function visit(node, path) {
    if (node.type === 'variable') {
      if (!Object.hasOwn(variableAssignment, node.name) || typeof variableAssignment[node.name] !== 'boolean') {
        throw new TypeError(`Missing or non-boolean assignment for ${node.name}.`);
      }
      usedVariables.add(node.name);
      const value = variableAssignment[node.name];
      nodes[path] = { type: node.type, value, subformula: node.name, childPaths: [] };
      return value;
    }
    const edges = node.type === 'negation' ? ['operand'] : ['left', 'right'];
    const childPaths = edges.map(edge => childPath(path, edge));
    // Evaluate both operands even when Boolean short-circuiting could skip one.
    const operandValues = edges.map((edge, index) => visit(node[edge], childPaths[index]));
    const value = evaluateConnective(node.type, operandValues);
    nodes[path] = { type: node.type, value, subformula: formatFormula(node), childPaths, operandValues };
    return value;
  }
  const correctValue = visit(formula, '/');
  if (Object.keys(variableAssignment).some(name => !usedVariables.has(name))) {
    throw new TypeError('Assignment contains variables absent from the formula.');
  }
  return { correctValue, variableAssignment: { ...variableAssignment }, nodes };
}
