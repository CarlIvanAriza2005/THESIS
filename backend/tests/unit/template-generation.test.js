import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { CONNECTIVES } from '../../src/domain/logic/formula.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { validateExerciseCandidate } from '../../src/domain/logic/exercise-candidate-validator.js';
import { exerciseIdentity } from '../../src/domain/logic/exercise-identity.js';
import { generateTemplateExercises, summarizeTemplateCoverage } from '../../src/domain/logic/template-exercise-generator.js';
import { EXERCISE_TEMPLATES } from '../../src/config/exercise-templates.js';
import { createAssessmentService } from '../../src/application/services/assessment.service.js';
import { createInMemoryExerciseReader } from '../../src/application/adapters/in-memory-exercise-reader.js';
import { exerciseView } from '../../src/api/routes/exercise.routes.js';

// Independent reference semantics written against the AST, not the production evaluator.
function reference(node, values) {
  switch (node.type) {
    case 'variable': return values[node.name];
    case 'negation': return !reference(node.operand, values);
    case 'conjunction': return reference(node.left, values) && reference(node.right, values);
    case 'disjunction': return reference(node.left, values) || reference(node.right, values);
    case 'implication': return !reference(node.left, values) || reference(node.right, values);
    case 'biconditional': return reference(node.left, values) === reference(node.right, values);
  }
  throw new Error('unexpected node');
}
const identity = (formula, assignment) => exerciseIdentity(parseFormula(formula), assignment);
const all = CONNECTIVES.flatMap(c => [1, 2, 3].map(d => generateTemplateExercises({ connectiveType: c, difficulty: d })));

test('Level 1 accepts repeated-variable binary forms and negation, and rejects two-variable forms', () => {
  for (const [formula, connective] of [['¬p', 'negation'], ['p∧p', 'conjunction'], ['p∨p', 'disjunction'], ['p→p', 'implication'], ['p↔p', 'biconditional']]) {
    for (const p of [true, false]) {
      const checked = validateExerciseCandidate({ formula, variableAssignment: { p }, proposedCorrectValue: reference(parseFormula(formula), { p }) },
        connective, { difficulty: 1 });
      assert.equal(checked.validationStatus, 'passed', formula);
      assert.equal(checked.evidence.actualDifficulty, 1);
    }
  }
  for (const [formula, assignment] of [['p∧q', { p: true, q: true }], ['¬¬p', { p: true }]]) {
    const connective = parseFormula(formula).type;
    const checked = validateExerciseCandidate({ formula, variableAssignment: assignment, proposedCorrectValue: reference(parseFormula(formula), assignment) },
      connective, { difficulty: 1 });
    assert.match(checked.evidence.reason, /difficulty/);
  }
});

test('every Level 1 cell has its single possible structure, with both assignments', () => {
  for (const c of CONNECTIVES) {
    const result = generateTemplateExercises({ connectiveType: c, difficulty: 1 });
    assert.equal(result.status, 'available');
    assert.equal(result.structureCount, 1);
    assert.deepEqual(result.exercises.map(e => e.variableAssignment), [{ p: true }, { p: false }]);
  }
});

test('every generated answer matches independent reference semantics and known truth-table rows', () => {
  for (const result of all) for (const e of result.exercises) {
    assert.equal(e.correctValue, reference(parseFormula(e.formula), e.variableAssignment), `${e.formula} ${JSON.stringify(e.variableAssignment)}`);
  }
  const find = (formula, assignment) => all.flatMap(r => r.exercises)
    .find(e => e.formula === formula && JSON.stringify(e.variableAssignment) === JSON.stringify(assignment));
  assert.equal(find('p→q', { p: true, q: false }).correctValue, false);
  assert.equal(find('p→q', { p: false, q: false }).correctValue, true);
  assert.equal(find('p∧¬q', { p: true, q: true }).correctValue, false);
  assert.equal(find('¬(p∨q)', { p: false, q: false }).correctValue, true);
  assert.equal(find('(p∨q)↔r', { p: false, q: false, r: false }).correctValue, true);
  assert.equal(find('p→p', { p: true }).correctValue, true);
  assert.equal(find('p→p', { p: false }).correctValue, true);
});

test('templates and generated items keep the existing difficulty classification and root connective', () => {
  for (const template of EXERCISE_TEMPLATES) {
    const ast = parseFormula(template.formula);
    assert.equal(classifyDifficulty(ast).level, template.difficulty, template.id);
    assert.equal(ast.type, template.connectiveType, template.id);
  }
  for (const result of all) for (const e of result.exercises) {
    assert.equal(e.difficultyLevel, result.difficulty);
    assert.equal(classifyDifficulty(parseFormula(e.formula)).level, result.difficulty);
    assert.equal(e.targetConnective, result.connectiveType);
  }
  assert.equal(new Set(EXERCISE_TEMPLATES.map(t => t.id)).size, EXERCISE_TEMPLATES.length);
});

test('identity normalizes notation, redundant parentheses, variable names, and operand order', () => {
  assert.equal(identity('¬(p)', { p: true }).item, identity('¬p', { p: true }).item);
  assert.equal(identity('¬(p)', { p: true }).formulaKey, identity('!p', { p: true }).formulaKey);
  assert.equal(identity('(p & q)', { p: true, q: false }).item, identity('p ∧ q', { p: true, q: false }).item);
  assert.equal(identity('¬q', { q: true }).item, identity('¬p', { p: true }).item);
  assert.equal(identity('q∧p', { q: true, p: false }).item, identity('p∧q', { p: true, q: false }).item);
  assert.notEqual(identity('p∧¬q', { p: true, q: true }).structure, identity('¬p∧q', { p: true, q: true }).structure);
  assert.notEqual(identity('p∧p', { p: true }).structure, identity('p∧q', { p: true, q: true }).structure);
  assert.equal(identity('p→q→r', { p: true, q: true, r: true }).structure, identity('p→(q→r)', { p: true, q: true, r: true }).structure);
  assert.notEqual(identity('(p→q)→r', { p: true, q: true, r: true }).structure, identity('p→(q→r)', { p: true, q: true, r: true }).structure);
});

test('assignment variants are accepted but flagged and add no structural diversity', () => {
  const existing = [{ formula: 'p∧q', variableAssignment: { p: true, q: true } }];
  const checked = validateExerciseCandidate({ formula: 'p ∧ q', variableAssignment: { p: true, q: false }, proposedCorrectValue: false },
    'conjunction', { difficulty: 2, existingExercises: existing });
  assert.equal(checked.validationStatus, 'passed');
  assert.equal(checked.evidence.assignmentVariant, true);
  assert.equal(checked.evidence.structure, '(x1 ∧ x2)');
  const result = generateTemplateExercises({ connectiveType: 'conjunction', difficulty: 2 });
  assert.equal(result.structureCount, 5);   // includes the proposed remediation template and-2e
  assert.equal(result.exercises.length, 20);
  assert.equal(result.exercises.filter(e => !e.assignmentVariant).length, result.structureCount);
});

test('true duplicates are rejected, including notation, renamed, and reordered copies', () => {
  const existing = [{ formula: '¬p', variableAssignment: { p: true } }, { formula: 'p∧q', variableAssignment: { p: true, q: false } }];
  for (const [formula, assignment, connective, value] of [['¬(p)', { p: true }, 'negation', false], ['¬r', { r: true }, 'negation', false],
    ['b∧a', { b: true, a: false }, 'conjunction', false]]) {
    const checked = validateExerciseCandidate({ formula, variableAssignment: assignment, proposedCorrectValue: value }, connective,
      { existingExercises: existing });
    assert.equal(checked.validationStatus, 'failed', formula);
    assert.equal(checked.evidence.duplicateItem, true);
  }
  const generated = generateTemplateExercises({ connectiveType: 'negation', difficulty: 1, existingExercises: existing });
  assert.deepEqual(generated.exercises.map(e => e.variableAssignment), [{ p: false }]);
  assert.equal(generated.skippedItems.length, 1);
  assert.match(generated.skippedItems[0].reason, /duplicates/);
});

test('invalid candidates and templates are rejected, never relocated to another level', () => {
  const templates = [
    { id: 'wrong-level', connectiveType: 'conjunction', difficulty: 1, formula: 'p∧q', source: 'test' },
    { id: 'wrong-root', connectiveType: 'conjunction', difficulty: 1, formula: 'p∨p', source: 'test' },
    { id: 'unparseable', connectiveType: 'conjunction', difficulty: 1, formula: 'p∧', source: 'test' },
    { id: 'valid', connectiveType: 'conjunction', difficulty: 1, formula: 'p∧p', source: 'test' },
    { id: 'same-shape', connectiveType: 'conjunction', difficulty: 1, formula: 'q ∧ q', source: 'test' },
  ];
  const result = generateTemplateExercises({ connectiveType: 'conjunction', difficulty: 1, templates });
  assert.deepEqual(result.rejectedTemplates.map(r => r.templateId), ['wrong-level', 'wrong-root', 'unparseable', 'same-shape']);
  assert.match(result.rejectedTemplates[0].reason, /difficulty/);
  assert.match(result.rejectedTemplates[1].reason, /Root connective/);
  assert.ok(result.exercises.every(e => e.templateId === 'valid' && e.difficultyLevel === 1));
  for (const bad of [{ formula: 'p∧q', variableAssignment: { p: true }, proposedCorrectValue: false },
    { formula: 'p∧q', variableAssignment: { p: true, q: true }, proposedCorrectValue: false }]) {
    assert.equal(validateExerciseCandidate(bad, 'conjunction', { difficulty: 2 }).validationStatus, 'failed');
  }
  assert.throws(() => generateTemplateExercises({ connectiveType: 'xor', difficulty: 1 }), TypeError);
  assert.throws(() => generateTemplateExercises({ connectiveType: 'negation', difficulty: 4 }), TypeError);
});

test('a level without templates is unavailable and does not fall back to another level', () => {
  const onlyLevel2 = EXERCISE_TEMPLATES.filter(t => t.difficulty === 2);
  for (const difficulty of [1, 3]) {
    const result = generateTemplateExercises({ connectiveType: 'implication', difficulty, templates: onlyLevel2 });
    assert.equal(result.status, 'unavailable');
    assert.deepEqual(result.exercises, []);
    assert.match(result.reason, new RegExp(`No approved templates exist for implication Level ${difficulty}`));
  }
  const exhausted = generateTemplateExercises({ connectiveType: 'implication', difficulty: 1,
    existingExercises: [{ formula: 'p→p', variableAssignment: { p: true } }, { formula: 'q→q', variableAssignment: { q: false } }] });
  assert.equal(exhausted.status, 'unavailable');
  assert.match(exhausted.reason, /No new template exercises remain/);
  assert.equal(summarizeTemplateCoverage(onlyLevel2).filter(r => r.status === 'unavailable').length, 10);
});

test('structures are interleaved, output is deterministic, and generation has no AI dependency', () => {
  for (const result of all) {
    const prefix = result.exercises.slice(0, result.structureCount);
    assert.equal(new Set(prefix.map(e => e.structure)).size, result.structureCount);
  }
  // A structure whose first assignments already exist still appears in the first round.
  const partial = generateTemplateExercises({ connectiveType: 'negation', difficulty: 2, existingExercises: [
    { formula: '¬¬p', variableAssignment: { p: true } }, { formula: '¬(p∧q)', variableAssignment: { p: true, q: true } },
    { formula: '¬(p∧q)', variableAssignment: { p: true, q: false } }] });
  assert.equal(new Set(partial.exercises.slice(0, 5).map(e => e.structure)).size, 5);
  assert.deepEqual(generateTemplateExercises({ connectiveType: 'biconditional', difficulty: 3 }),
    generateTemplateExercises({ connectiveType: 'biconditional', difficulty: 3 }));
  const source = readFileSync(new URL('../../src/domain/logic/template-exercise-generator.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /integrations\/ai|provider/i);
  const items = all.flatMap(r => r.exercises.map(e => identity(e.formula, e.variableAssignment).item));
  assert.equal(new Set(items).size, items.length);
});

test('identity refuses missing, extra, or non-Boolean assignment values instead of coercing them', () => {
  for (const assignment of [{ p: true }, { p: 'yes', q: 1 }, { p: true, q: false, r: true }, null]) {
    assert.throws(() => identity('p∧q', assignment), TypeError);
  }
});

test('malformed existing entries fail closed with the offending index', () => {
  const candidate = { formula: 'p∧q', variableAssignment: { p: false, q: false }, proposedCorrectValue: false };
  const valid = { formula: 'p∨q', variableAssignment: { p: true, q: true } };
  for (const bad of [{ formula: 'a∧b', variableAssignment: { a: false } }, { formula: '(', variableAssignment: {} }, null]) {
    assert.throws(() => validateExerciseCandidate(candidate, 'conjunction', { existingExercises: [valid, bad] }),
      e => e instanceof TypeError && /Existing exercise 1 is invalid/.test(e.message));
  }
  assert.throws(() => validateExerciseCandidate(candidate, 'conjunction', { existingExercises: 'p∧q' }), /must be an array/);
});

const nodeAt = (ast, path) => path.split('/').filter(Boolean).reduce((node, edge) => node[edge], ast);
const prefixes = { negation: 'NEG_', conjunction: 'AND_', disjunction: 'OR_', implication: 'IMP_', biconditional: 'IFF_' };
test('every generated item is served and graded by the real assessment pipeline', async () => {
  const items = all.flatMap(r => r.exercises).map((e, i) => ({ ...e,
    id: `30000000-0000-4000-8000-${String(i).padStart(12, '0')}`, version: 'template-v1:test' }));
  const service = createAssessmentService({ exerciseReader: createInMemoryExerciseReader(items) });
  for (const item of items) {
    const ast = parseFormula(item.formula);
    const view = exerciseView(item);
    assert.equal(view.difficultyLevel, item.difficultyLevel);
    assert.equal(Object.hasOwn(view, 'correctValue'), false);
    // Every operation except the root is offered as a step.
    assert.equal(view.intermediateSteps.length, classifyDifficulty(ast).measures.connectiveCount - 1);
    const steps = view.intermediateSteps.map(s => ({ operationPath: s.operationPath,
      value: String(reference(nodeAt(ast, s.operationPath), item.variableAssignment)) }));
    const submit = finalValue => service.submit({ exerciseId: item.id, studentId: 'unused', response: { finalValue, intermediateValues: steps } });
    const right = await submit(String(item.correctValue));
    assert.equal(right.isCorrect, true, item.formula);
    assert.deepEqual(right.violations, []);
    // Correct steps and a wrong final answer pinpoint a violation of the root connective.
    const wrong = await submit(String(!item.correctValue));
    assert.equal(wrong.isCorrect, false);
    assert.equal(wrong.correctValue, item.correctValue);
    assert.ok(wrong.violations.length >= 1, item.formula);
    assert.ok(wrong.violations.every(v => v.violationIdentifier.startsWith(prefixes[ast.type])), item.formula);
  }
  assert.equal(items.length, 246);   // 49 templates, all assignments
});
