export const CONNECTIVES = Object.freeze([
  'negation', 'conjunction', 'disjunction', 'implication', 'biconditional',
]);

const symbols = Object.freeze({
  conjunction: '∧', disjunction: '∨', implication: '→', biconditional: '↔',
});

// AST: { type: 'variable', name }, { type: 'negation', operand },
// or { type: <binary connective>, left, right }. No string execution or coercion.
export function validateFormula(formula) {
  const ancestors = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      throw new TypeError('Formula nodes must be objects.');
    }
    if (ancestors.has(node)) throw new TypeError('Formula must not contain cycles.');
    ancestors.add(node);
    let keys;
    if (node.type === 'variable') {
      keys = ['type', 'name'];
      if (typeof node.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(node.name)) {
        throw new TypeError('Variable names must be identifiers.');
      }
    } else if (node.type === 'negation') {
      keys = ['type', 'operand'];
      visit(node.operand);
    } else if (Object.hasOwn(symbols, node.type)) {
      keys = ['type', 'left', 'right'];
      visit(node.left);
      visit(node.right);
    } else {
      throw new TypeError('Unsupported formula node type.');
    }
    if (Object.keys(node).length !== keys.length || keys.some(key => !Object.hasOwn(node, key))) {
      throw new TypeError('Unexpected or missing formula fields.');
    }
    ancestors.delete(node);
  }
  visit(formula);
  return formula;
}

export function childPath(parent, child) {
  return `${parent === '/' ? '' : parent}/${child}`;
}

export function formatFormula(formula) {
  validateFormula(formula);
  function render(node) {
    if (node.type === 'variable') return node.name;
    if (node.type === 'negation') return `¬${render(node.operand)}`;
    return `(${render(node.left)} ${symbols[node.type]} ${render(node.right)})`;
  }
  return render(formula);
}
