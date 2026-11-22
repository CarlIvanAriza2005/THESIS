import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { EXERCISE_TEMPLATES } from '../../src/config/exercise-templates.js';
import { TEMPLATE_ANNOTATIONS, ANNOTATION_STATUS } from '../../src/config/template-annotations.js';
import { isEquivalent, misconceptionEvidence } from '../../src/domain/logic/annotation-checks.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';

const added = EXERCISE_TEMPLATES.filter(t => t.source === 'engineering-proposed');
const entries = added.map(t => [t, TEMPLATE_ANNOTATIONS[t.id]]);
const TEXT_FIELDS = ['concept', 'truthCondition', 'misconception', 'explanation', 'computerStudiesExample'];
const PREFIX = { negation: 'NEG_', conjunction: 'AND_', disjunction: 'OR_', implication: 'IMP_', biconditional: 'IFF_' };

test('exactly the 21 engineering-proposed templates are annotated; author material is not', () => {
  assert.equal(added.length, 21);
  assert.deepEqual(Object.keys(TEMPLATE_ANNOTATIONS).sort(), added.map(t => t.id).sort());
  for (const t of EXERCISE_TEMPLATES.filter(t => t.source !== 'engineering-proposed')) {
    assert.equal(Object.hasOwn(TEMPLATE_ANNOTATIONS, t.id), false, t.id);
  }
  assert.ok(Object.isFrozen(TEMPLATE_ANNOTATIONS) && Object.values(TEMPLATE_ANNOTATIONS).every(Object.isFrozen));
});

test('annotations carry the recorded approval status, complete concise text, and no claims inside the text', () => {
  assert.equal(ANNOTATION_STATUS, 'adviser-approved-2026-10-21');
  for (const [t, n] of entries) {
    for (const field of TEXT_FIELDS) assert.ok(typeof n[field] === 'string' && n[field].trim().length > 10, `${t.id}.${field}`);
    assert.ok(n.explanation.split(/\s+/).length <= 60, `${t.id} explanation is over 60 words`);
    for (const field of TEXT_FIELDS) assert.doesNotMatch(n[field], /approved|validated|proven effective/i, `${t.id}.${field}`);
  }
});

test('stated equivalences hold over every assignment and are not restatements', () => {
  for (const [t, n] of entries) {
    if (n.equivalentTo === null) continue;
    assert.ok(isEquivalent(t.formula, n.equivalentTo), `${t.id}: ${t.formula} is not equivalent to ${n.equivalentTo}`);
    assert.notEqual(JSON.stringify(parseFormula(n.equivalentTo)), JSON.stringify(parseFormula(t.formula)), t.id);
  }
});

test('each misconception produces wrong answers and the stated diagnostic violations', () => {
  for (const [t, n] of entries) {
    const evidence = misconceptionEvidence(t.formula, n.misconceivedAs);
    assert.ok(evidence.differingAssignments > 0, `${t.id}: misconception never changes the answer`);
    assert.deepEqual(n.expectedViolations, evidence.violations, t.id);
    assert.ok(n.expectedViolations.length > 0);
    for (const id of n.expectedViolations) {
      assert.ok(VIOLATION_IDENTIFIERS.includes(id), id);
      assert.ok(id.startsWith(PREFIX[t.connectiveType]), `${t.id}: ${id} is not a ${t.connectiveType} violation`);
    }
  }
});

test('verification helpers reject non-equivalence and mismatched variables', () => {
  assert.equal(isEquivalent('p→q', 'q→p'), false);
  assert.equal(isEquivalent('p→q', '¬q→¬p'), true);
  assert.throws(() => isEquivalent('p∧q', 'p∧r'), TypeError);
  assert.deepEqual(misconceptionEvidence('p∧q', 'q∧p'), { differingAssignments: 0, violations: [] });
});

test('annotations reach runtime only through the association helper, never grading, mastery, or remediation', () => {
  const src = fileURLToPath(new URL('../../src/', import.meta.url));
  const files = [];
  const walk = dir => readdirSync(dir).forEach(name => {
    const path = join(dir, name);
    statSync(path).isDirectory() ? walk(path) : path.endsWith('.js') && files.push(path);
  });
  walk(src);
  const rel = file => file.slice(src.length).replaceAll('\\', '/');
  const importers = pattern => files.filter(f => pattern.test(readFileSync(f, 'utf8'))).map(rel).sort();
  assert.deepEqual(importers(/from '[^']*template-annotations\.js'/), ['domain/logic/template-association.js']);
  assert.deepEqual(importers(/from '[^']*annotation-checks\.js'/), []);
  // Allowed consumers of annotation-derived context: explanation, note, and suggestion paths.
  const allowed = ['api/routes/exercise.routes.js', 'application/services/ai-feedback.service.js',
    'application/services/practice-recommendation.service.js'];
  for (const file of importers(/from '[^']*template-association\.js'/)) assert.ok(allowed.includes(file), file);
  for (const file of files.filter(f => /rule-engine|assessment\.service|test-assessment|repositories|test-repository|diagnostics/.test(rel(f)))) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /template-association|template-annotations|practice-recommendation/, rel(file));
  }
});
