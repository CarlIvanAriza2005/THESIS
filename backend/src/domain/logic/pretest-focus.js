import { parseFormula } from './formula-parser.js';
import { CONNECTIVES } from './formula.js';
import { VIOLATION_IDENTIFIERS } from '../diagnostics/rule-violation-identifier.js';

// "Where to focus" after the pre-test (adviser request, 2026-11-24). From the student's
// scored pre-test responses, per logic operation (the item's main operation): correct
// final answers out of the items for it, and the mistake type the rule engine recorded
// most often for that operation (from any step of any item). Weakest first: lowest share
// correct, then course order. A tie between mistake types goes to the engine's fixed order.
//
// Leak boundary: the input carries formulas and diagnostics (server side only); the output
// carries only { operation, correct, total, mistake } per operation. No formula, truth
// value, answer, correct answer, item ID or position leaves this function, because the
// post-test reuses the pre-test formulas.
const OPERATION_OF_PREFIX = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };
export const violationOperation = id => (VIOLATION_IDENTIFIERS.includes(id) ? OPERATION_OF_PREFIX[id.split('_')[0]] : null);

// responses: [{ formula, isCorrect, violations: [violationIdentifier] }]
export function summarizeFocus(responses) {
  const areas = new Map(CONNECTIVES.map(operation => [operation, { operation, correct: 0, total: 0, counts: new Map() }]));
  for (const response of responses) {
    let operation = null;
    try { operation = parseFormula(response.formula).type; } catch { /* an item without a usable formula is not counted */ }
    const area = areas.get(operation);
    if (area) { area.total++; if (response.isCorrect === true) area.correct++; }
    for (const id of response.violations ?? []) {
      const owner = areas.get(violationOperation(id));
      if (owner) owner.counts.set(id, (owner.counts.get(id) ?? 0) + 1);
    }
  }
  const order = operation => CONNECTIVES.indexOf(operation);
  return [...areas.values()].filter(a => a.total > 0)
    .sort((a, b) => a.correct / a.total - b.correct / b.total || order(a.operation) - order(b.operation))
    .map(a => {
      const [mistake] = [...a.counts.entries()]
        .sort(([x, m], [y, n]) => n - m || VIOLATION_IDENTIFIERS.indexOf(x) - VIOLATION_IDENTIFIERS.indexOf(y))[0] ?? [null];
      return { operation: a.operation, correct: a.correct, total: a.total, mistake };
    });
}
