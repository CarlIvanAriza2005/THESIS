import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { variablesOf, reservationKey } from '../../src/domain/logic/reservation-identity.js';
import { allAssignments, formulaRelation } from '../../src/domain/logic/test-overlap.js';
import { sourceTestItems } from '../../src/persistence/protected-test-items.js';
import { EXERCISE_TEMPLATES, isPracticeTemplate } from '../../src/config/exercise-templates.js';
import { MANUAL_EXERCISE_FIXTURES } from '../../src/config/manual-exercise-fixtures.js';
import { RETIRED_PRACTICE_EXERCISES, RETIRED_PRACTICE_VERSIONS } from '../../src/config/retired-practice-exercises.js';

// Decision C1 across every committed source of practice content, whatever its origin.
// A source item is active practice unless it is itself a formal test item (reserved, so
// never shown in practice) or listed in retired-practice-exercises.js. No active item may
// have a formula identical or logically equivalent to a test item formula.
// (Database-only rows are covered by scripts/c1-practice-audit.js and the production copy,
// which refuses a catalog that fails the same check.)
const docs = new URL('../../../docs/', import.meta.url);
const json = path => JSON.parse(readFileSync(new URL(path, docs), 'utf8'));
const keyOf = (formula, assignment) => { try { return reservationKey(formula, assignment); } catch { return null; } };

const tests = sourceTestItems();
const testKeys = new Set(tests.map(t => keyOf(t.formula, t.variableAssignment)));
const testAsts = tests.map(t => ({ t, ast: parseFormula(t.formula) }));

function practiceSources() {
  const author = json('author-exercises-28/input.json').map(i => ({ origin: `author row ${i.row}`, version: 'author-reviewed-28-v1',
    formula: i.formula, variableAssignment: i.variableAssignment }));
  const templates = EXERCISE_TEMPLATES.filter(t => isPracticeTemplate(t.id)).flatMap(t =>
    allAssignments(variablesOf(parseFormula(t.formula))).map(a => ({ origin: `template ${t.id}`, version: `template-v1:${t.id}`, formula: t.formula, variableAssignment: a })));
  const manual = MANUAL_EXERCISE_FIXTURES.map(f => ({ origin: 'manual fixture', version: 'manual-test-v1', formula: f.formula, variableAssignment: f.assignment }));
  const aiReports = ['ai-exercise-level1-batch/report.json',
    ...(existsSync(new URL('ai-exercise-l23-batch/', docs)) ? readdirSync(new URL('ai-exercise-l23-batch/', docs), { withFileTypes: true })
      .filter(d => d.isDirectory()).map(d => `ai-exercise-l23-batch/${d.name}/report.json`).filter(p => existsSync(new URL(p, docs))) : [])];
  const ai = aiReports.flatMap(p => json(p).results.filter(r => r.stored).map(r => {
    const item = r.exercise ?? r.candidate;
    return { origin: `AI ${p.split('/')[0]} ${r.label}`, version: 'ai-rule-validated-v2', formula: item.formula, variableAssignment: item.variableAssignment };
  }));
  return { author, templates, manual, ai };
}
const isTestItem = i => testKeys.has(keyOf(i.formula, i.variableAssignment));
const isRetired = i => RETIRED_PRACTICE_VERSIONS.some(v => i.version.startsWith(v.versionPrefix))
  || RETIRED_PRACTICE_EXERCISES.some(r => r.version === i.version && keyOf(r.formula, r.variableAssignment) === keyOf(i.formula, i.variableAssignment));
const overlapOf = i => { const ast = parseFormula(i.formula); return testAsts.find(({ ast: t }) => formulaRelation(t, ast)); };

test('every practice source is read', () => {
  const s = practiceSources();
  assert.equal(s.author.length, 28);
  assert.ok(s.templates.length > 100);
  assert.equal(s.manual.length, 2);
  assert.ok(s.ai.length >= 2);
});

test('no active practice item of any origin is identical or equivalent to a formal test item (decision C1)', () => {
  const all = Object.values(practiceSources()).flat();
  const violations = all.filter(i => !isTestItem(i) && !isRetired(i)).flatMap(i => {
    const hit = overlapOf(i);
    return hit ? [`${i.origin} ${i.formula} -> ${hit.t.setId} #${hit.t.position}`] : [];
  });
  assert.deepEqual(violations, [], `Retire these or change them:\n${violations.join('\n')}`);
});

test('each retirement is a real C1 violation in a committed source, with a reason', () => {
  const all = Object.values(practiceSources()).flat();
  for (const r of RETIRED_PRACTICE_EXERCISES) {
    const source = all.filter(i => i.version === r.version && keyOf(i.formula, i.variableAssignment) === keyOf(r.formula, r.variableAssignment));
    assert.equal(source.length, 1, `${r.formula} must match exactly one source item`);
    assert.ok(!isTestItem(source[0]), 'a test item is reserved, not retired');
    assert.ok(overlapOf(source[0]), `${r.formula} does not overlap a test item, so C1 does not justify retiring it`);
    assert.match(r.reason, /C1/);
    assert.match(r.retiredOn, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('AI-generated exercises (ai-rule-validated-*) are retired as a whole version (author decision 2026-11-25)', () => {
  assert.deepEqual(RETIRED_PRACTICE_VERSIONS.map(v => [v.versionPrefix, v.reason, v.retiredOn]), [['ai-rule-validated-', 'ai-exercises-removed-2026-11-25', '2026-11-25']]);
  const ai = practiceSources().ai;
  assert.ok(ai.length > 0 && ai.every(isRetired), 'every AI exercise in the committed batch records counts as retired');
});
