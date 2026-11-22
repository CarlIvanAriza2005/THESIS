import test from 'node:test';
import assert from 'node:assert/strict';
import { templateAnnotationFor, aboutFormulaView } from '../../src/domain/logic/template-association.js';
import { TEMPLATE_ANNOTATIONS } from '../../src/config/template-annotations.js';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { variablesOf } from '../../src/domain/logic/reservation-identity.js';
import { allAssignments } from '../../src/domain/logic/annotation-checks.js';
import { EXERCISE_TEMPLATES, TEST_OVERLAP_EXCLUDED } from '../../src/config/exercise-templates.js';

const exercise = (overrides = {}) => ({ id: 'x', version: 'template-v1:neg-2c', formula: '¬(p∨q)',
  targetConnective: 'negation', variableAssignment: { p: false, q: false }, ...overrides });

test('an explicit template version with matching formula and connective resolves its annotation', () => {
  const found = templateAnnotationFor(exercise());
  assert.equal(found.templateId, 'neg-2c');
  assert.equal(found.annotation, TEMPLATE_ANNOTATIONS['neg-2c']);
  assert.equal(found.annotationStatus, 'adviser-approved-2026-10-21');
  // Notation differences in the stored formula still match the same parsed template.
  assert.equal(templateAnnotationFor(exercise({ formula: '!(p | q)' })).templateId, 'neg-2c');
});

test('no association without an explicit, known, annotated template', () => {
  for (const overrides of [
    { version: 'v1' },                                    // ordinary catalog exercise
    { version: 'ai-rule-validated-v2' },
    { version: 'template-v1:unknown-9z' },                // unknown template
    { version: 'template-v1:and-2a', formula: 'p∧q', targetConnective: 'conjunction' }, // author template: not annotated
    { version: 'template-v2:neg-2c' },                    // other template version
    { version: 'template-v1:neg-2c ' },
    { version: undefined },
  ]) assert.equal(templateAnnotationFor(exercise(overrides)), null, JSON.stringify(overrides));
});

test('a matching formula alone never creates an association, and mismatches are rejected', () => {
  assert.equal(templateAnnotationFor(exercise({ version: 'v1' })), null);
  assert.equal(templateAnnotationFor(exercise({ formula: '¬p∧¬q' })), null);      // equivalent, but not the template
  assert.equal(templateAnnotationFor(exercise({ targetConnective: 'disjunction' })), null);
  assert.equal(templateAnnotationFor(exercise({ formula: '(' })), null);
  assert.equal(templateAnnotationFor(null), null);
});

test('the student-facing view contains concept text only, never answers or misconception models', () => {
  const view = aboutFormulaView(templateAnnotationFor(exercise()));
  assert.deepEqual(Object.keys(view).sort(), ['annotationStatus', 'computerStudiesExample', 'concept', 'explanation', 'templateId']);
  const text = JSON.stringify(view);
  for (const hidden of ['misconceivedAs', 'expectedViolations', 'truthCondition', 'equivalentTo', 'correctValue', 'variableAssignment']) {
    assert.equal(text.includes(hidden), false, hidden);
  }
});

test('templates excluded by decision C1 are never linked, even with a matching stored row', () => {
  assert.equal(templateAnnotationFor({ id: 'x', version: 'template-v1:neg-2d', formula: '¬(p→q)', targetConnective: 'negation',
    variableAssignment: { p: false, q: false } }), null);
  assert.equal(templateAnnotationFor({ id: 'x', version: 'template-v1:or-2c', formula: '¬p∨q', targetConnective: 'disjunction',
    variableAssignment: { p: false, q: false } }), null);
});

test('the C1 exclusion list is exactly the templates identical or equivalent to a published test item', () => {
  const sets = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
  const items = [...sets.pretest, ...sets.posttest].map(i => parseFormula(i.formula));
  const permutations = list => list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(r => [x, ...r]));
  const rename = (n, m) => n.type === 'variable' ? { type: 'variable', name: m[n.name] } : n.type === 'negation'
    ? { type: 'negation', operand: rename(n.operand, m) } : { type: n.type, left: rename(n.left, m), right: rename(n.right, m) };
  // Identical structures are also equivalent, so one truth-table check under every renaming covers both relations.
  const overlaps = (item, template) => {
    const [iv, tv] = [variablesOf(item), variablesOf(template)];
    return iv.length === tv.length && permutations(iv).some(order => {
      const renamed = rename(template, Object.fromEntries(tv.map((v, i) => [v, order[i]])));
      return allAssignments(iv).every(a => evaluateFormula(item, a).correctValue === evaluateFormula(renamed, a).correctValue);
    });
  };
  const computed = EXERCISE_TEMPLATES.filter(t => items.some(item => overlaps(item, parseFormula(t.formula)))).map(t => t.id).sort();
  assert.deepEqual([...TEST_OVERLAP_EXCLUDED].sort(), computed);
  assert.equal(computed.length, 17);
});
