import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';

// The guided first exercise: a demo of the practice screen. STATUS: pending adviser review
// (docs/learning-content-review.md). Served only by GET /api/v1/exercises/demo, behind the
// practice lock, because its answers and explanations state truth rules. The browser checks
// the student's choices against these values itself: nothing is posted, recorded or counted.
// (p → q) ∧ r is the guide's worked example; with these values it matches no test item.
export const PRACTICE_DEMO_STATUS = 'pending adviser review';
export const PRACTICE_DEMO = Object.freeze({
  id: 'demo', version: 'practice-demo-v1', formula: '(p → q) ∧ r',
  variableAssignment: Object.freeze({ p: true, q: false, r: true }), targetConnective: 'conjunction',
});
const WHY = Object.freeze({
  '/left': 'Here p is true and q is false. An "if … then" statement is false only when the "if" part is true and the "then" part is false, so p → q is false.',
  '/': 'The ∧ joins the value from step 1 (false) with r (true). An "and" statement is true only when both parts are true, so the whole statement is false.',
});

// exerciseView: the same view the practice screen gets for a real exercise.
export function practiceDemo(exerciseView) {
  const evaluation = evaluateFormula(parseFormula(PRACTICE_DEMO.formula), PRACTICE_DEMO.variableAssignment);
  const exercise = { ...exerciseView(PRACTICE_DEMO), exerciseId: 'demo' };
  const paths = exercise.intermediateSteps.map(s => s.operationPath);
  return {
    demo: true, recorded: false, status: PRACTICE_DEMO_STATUS, exercise,
    answers: Object.fromEntries([...paths.map(p => [p, evaluation.nodes[p].value]), ['final', evaluation.correctValue]]),
    explanations: Object.fromEntries([...paths.map(p => [p, WHY[p]]), ['final', WHY['/']]]),
  };
}
