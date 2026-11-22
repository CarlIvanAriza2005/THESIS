import { parseFormula } from '../logic/formula-parser.js';
import { evaluateFormula } from '../logic/truth-evaluator.js';
import { assessResponse } from './assess-response.js';

// For each operation step of an item, the violation a wrong answer at that step
// would produce, as reported by the existing diagnostic engine (every other
// step answered correctly). A student holding that misconception answers the
// step wrongly, so the item can reveal it there.
export function stepExposures(formula, variableAssignment) {
  const ast = typeof formula === 'string' ? parseFormula(formula) : formula;
  const evaluation = evaluateFormula(ast, variableAssignment);
  const steps = Object.entries(evaluation.nodes).filter(([, node]) => node.type !== 'variable');
  return steps.map(([path, node]) => {
    const intermediateValues = steps.filter(([p]) => p !== '/')
      .map(([p, n]) => ({ operationPath: p, value: String(p === path ? !n.value : n.value) }));
    const finalValue = String(path === '/' ? !evaluation.correctValue : evaluation.correctValue);
    const violation = assessResponse(ast, variableAssignment, { finalValue, intermediateValues }).diagnostic.violations
      .find(v => v.evidence.operationPath === path);
    return { path, value: node.value, violationIdentifier: violation?.violationIdentifier ?? null };
  }).filter(step => step.violationIdentifier);
}

// Misconception types an item can reveal at any step, and at its final answer.
export function itemExposure(formula, variableAssignment) {
  const steps = stepExposures(formula, variableAssignment);
  return { any: new Set(steps.map(s => s.violationIdentifier)), final: new Set(steps.filter(s => s.path === '/').map(s => s.violationIdentifier)) };
}
