import { DIFFICULTY_BANDS } from '../../config/policy-constants.js';

// Pure AST classification using independent connective and variable bands.
export function classifyDifficulty(ast) {
  const variables = new Set();
  const ancestors = new Set();
  let connectiveCount = 0;
  function visit(node) {
    if (!node || typeof node !== 'object' || Array.isArray(node) || ancestors.has(node)) throw new TypeError('Invalid or cyclic AST.');
    ancestors.add(node);
    if (node.type === 'variable') {
      if (typeof node.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(node.name)) throw new TypeError('Invalid variable.');
      variables.add(node.name);
    } else {
      connectiveCount++;
      if (node.type === 'negation') visit(node.operand);
      else if (['conjunction', 'disjunction', 'implication', 'biconditional'].includes(node.type)) {
        visit(node.left); visit(node.right);
      } else throw new TypeError('Unsupported AST node.');
    }
    ancestors.delete(node);
  }
  visit(ast);
  const distinctVariableCount = variables.size;
  const measures = { connectiveCount, distinctVariableCount };
  const bandFor = (count, boundary) => Number(Object.entries(DIFFICULTY_BANDS)
    .find(([, band]) => count <= band[boundary])[0]);
  const connectiveLevel = bandFor(connectiveCount, 'maxConnectives');
  const variableLevel = bandFor(distinctVariableCount, 'maxVariables');
  return { status: 'classified', level: Math.max(connectiveLevel, variableLevel), measures };
}
