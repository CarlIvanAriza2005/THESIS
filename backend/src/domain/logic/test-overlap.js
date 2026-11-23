import { parseFormula } from './formula-parser.js';
import { evaluateFormula } from './truth-evaluator.js';
import { exerciseIdentity } from './exercise-identity.js';
import { reservationKey, variablesOf } from './reservation-identity.js';

// Adviser decision C1 (reported by the author on 2026-10-21): practice material that is
// identical or logically equivalent to a formal pre-test/post-test item is excluded.
// This is the one implementation of that check, shared by the template overlap report
// (which produced TEST_OVERLAP_EXCLUDED) and AI exercise storage.

// Every assignment of the given variables, all true first. (annotation-checks.js has the
// same helper, but src/ must not import it; see tests/unit/template-annotations.test.js.)
export const allAssignments = names => Array.from({ length: 2 ** names.length }, (_, mask) =>
  Object.fromEntries(names.map((name, i) => [name, !((mask >> (names.length - 1 - i)) & 1)])));

// Shape after renaming variables by first occurrence: p ∧ q, a ∧ b and q ∧ p share one.
export const structureOf = ast => exerciseIdentity(ast, Object.fromEntries(variablesOf(ast).map(v => [v, true]))).structure;

const permutations = list => list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(r => [x, ...r]));
const rename = (node, map) => node.type === 'variable' ? { type: 'variable', name: map[node.name] }
  : node.type === 'negation' ? { type: 'negation', operand: rename(node.operand, map) }
  : { type: node.type, left: rename(node.left, map), right: rename(node.right, map) };

// Same truth table under some one-to-one renaming of the other formula's variables.
export function equivalentUnderRenaming(itemAst, otherAst) {
  const [iv, ov] = [variablesOf(itemAst), variablesOf(otherAst)];
  if (iv.length !== ov.length) return false;
  return permutations(iv).some(order => {
    const renamed = rename(otherAst, Object.fromEntries(ov.map((v, i) => [v, order[i]])));
    return allAssignments(iv).every(a => evaluateFormula(itemAst, a).correctValue === evaluateFormula(renamed, a).correctValue);
  });
}

// 'identical' (same formula after notation normalization and renaming), 'equivalent'
// (same truth table under a renaming), or null. Truth values play no part.
export function formulaRelation(testAst, otherAst) {
  if (structureOf(testAst) === structureOf(otherAst)) return 'identical';
  return equivalentUnderRenaming(testAst, otherAst) ? 'equivalent' : null;
}

const keyOf = (ast, assignment) => { try { return reservationKey(ast, assignment); } catch { return null; } };

// How a candidate exercise collides with the protected test items, or null if it does not.
//   kind 'exact-test-item': the same task (formula and truth values) under renaming and
//                           commutative operand swaps
//   kind 'test-formula':    an identical or logically equivalent formula with any truth values
// protectedItems: [{ formula, variableAssignment, ...labels }]; labels are passed through.
export function testItemOverlap(candidate, protectedItems) {
  const ast = typeof candidate.formula === 'string' ? parseFormula(candidate.formula) : candidate.formula;
  const key = keyOf(ast, candidate.variableAssignment);
  const parsed = protectedItems.map(item => ({ item, ast: parseFormula(item.formula) }));
  const exact = key && parsed.find(p => keyOf(p.ast, p.item.variableAssignment) === key);
  if (exact) return { kind: 'exact-test-item', relation: 'identical', item: exact.item };
  for (const p of parsed) {
    const relation = formulaRelation(p.ast, ast);
    if (relation) return { kind: 'test-formula', relation, item: p.item };
  }
  return null;
}
