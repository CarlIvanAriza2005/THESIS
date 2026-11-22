import { parseFormula } from './formula-parser.js';

// Identity of a reserved assessment item, shared by population and read-time
// checks. Two items are the same when they match after:
//   1. notation/parenthesis normalization (parsing),
//   2. a one-to-one renaming of variables, and
//   3. swapping operands of commutative connectives (∧, ∨, ↔; never →),
// with every variable keeping its truth value. Not covered, by design: regrouping
// ((p∧q)∧r vs p∧(q∧r)) and logically equivalent but differently built formulas
// (p→q vs ¬p∨q). Those are related items, not copies; see docs.
const COMMUTATIVE = new Set(['conjunction', 'disjunction', 'biconditional']);
export const MAX_RESERVATION_VARIABLES = 6;

export function variablesOf(node, names = []) {
  if (node.type === 'variable') { if (!names.includes(node.name)) names.push(node.name); }
  else if (node.type === 'negation') variablesOf(node.operand, names);
  else { variablesOf(node.left, names); variablesOf(node.right, names); }
  return names;
}

function permutations(list) {
  if (list.length <= 1) return [list];
  return list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]));
}

// Smallest rendering over every variable renaming, with commutative operands
// sorted and each leaf carrying its value. Code-unit comparison: no locale.
export function reservationKey(formula, variableAssignment) {
  const ast = typeof formula === 'string' ? parseFormula(formula) : formula;
  const names = variablesOf(ast);
  if (!variableAssignment || typeof variableAssignment !== 'object' || Object.keys(variableAssignment).length !== names.length ||
      names.some(name => typeof variableAssignment[name] !== 'boolean')) {
    throw new TypeError('Reservation identity requires exactly one Boolean value per formula variable.');
  }
  if (names.length > MAX_RESERVATION_VARIABLES) throw new TypeError('Too many variables for reservation identity.');
  let best = null;
  for (const order of permutations(names)) {
    const index = new Map(order.map((name, i) => [name, i + 1]));
    const render = node => {
      if (node.type === 'variable') return `x${index.get(node.name)}=${variableAssignment[node.name] ? 'T' : 'F'}`;
      if (node.type === 'negation') return `not(${render(node.operand)})`;
      let [left, right] = [render(node.left), render(node.right)];
      if (COMMUTATIVE.has(node.type) && right < left) [left, right] = [right, left];
      return `${node.type}(${left},${right})`;
    };
    const rendered = render(ast);
    if (best === null || rendered < best) best = rendered;
  }
  return best;
}
