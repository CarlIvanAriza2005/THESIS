import { parseFormula } from './formula-parser.js';
import { evaluateFormula } from './truth-evaluator.js';
import { assessResponse } from '../diagnostics/assess-response.js';

// Verification helpers for educational annotations. Used by tests and the
// review-sheet generator, not by grading, mastery, or remediation.

function variablesOf(node, names = []) {
  if (node.type === 'variable') { if (!names.includes(node.name)) names.push(node.name); }
  else if (node.type === 'negation') variablesOf(node.operand, names);
  else { variablesOf(node.left, names); variablesOf(node.right, names); }
  return names;
}

function sameVariables(a, b) {
  const [left, right] = [variablesOf(a), variablesOf(b)];
  if (left.length !== right.length || left.some(name => !right.includes(name))) {
    throw new TypeError('Compared formulas must use the same variables.');
  }
  return left;
}

// Every assignment, all true first, in first-occurrence variable order.
export function allAssignments(names) {
  return Array.from({ length: 2 ** names.length }, (_, mask) =>
    Object.fromEntries(names.map((name, i) => [name, !((mask >> (names.length - 1 - i)) & 1)])));
}

export function isEquivalent(formula, other) {
  const [a, b] = [parseFormula(formula), parseFormula(other)];
  return allAssignments(sameVariables(a, b)).every(v => evaluateFormula(a, v).correctValue === evaluateFormula(b, v).correctValue);
}

// Where a student who evaluates `misconceived` instead of `formula` answers
// wrongly, and which violations the existing diagnostic engine then reports
// when every intermediate step is answered correctly.
export function misconceptionEvidence(formula, misconceived) {
  const [ast, wrong] = [parseFormula(formula), parseFormula(misconceived)];
  const violations = new Set();
  let differingAssignments = 0;
  for (const assignment of allAssignments(sameVariables(ast, wrong))) {
    const evaluation = evaluateFormula(ast, assignment);
    const studentValue = evaluateFormula(wrong, assignment).correctValue;
    if (studentValue === evaluation.correctValue) continue;
    differingAssignments++;
    const intermediateValues = Object.entries(evaluation.nodes)
      .filter(([path, node]) => path !== '/' && node.type !== 'variable')
      .map(([operationPath, node]) => ({ operationPath, value: String(node.value) }));
    const { diagnostic } = assessResponse(ast, assignment, { finalValue: String(studentValue), intermediateValues });
    for (const v of diagnostic.violations) violations.add(v.violationIdentifier);
  }
  return { differingAssignments, violations: [...violations].sort() };
}
