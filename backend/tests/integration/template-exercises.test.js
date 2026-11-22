import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { exerciseView } from '../../src/api/routes/exercise.routes.js';
import { storeTemplateExercises, populateTemplateCatalog } from '../../src/persistence/store-template-exercises.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { exerciseIdentity } from '../../src/domain/logic/exercise-identity.js';
import { TEST_OVERLAP_EXCLUDED } from '../../src/config/exercise-templates.js';
import { storeExerciseCandidate } from '../../src/persistence/store-exercise-candidate.js';

let db, pool;
const count = async () => Number((await pool.query('SELECT count(*) FROM exercises')).rows[0].count);
before(async () => {
  db = new PGlite();
  pool = {
    async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; },
  };
  await migrate(pool);
});
after(async () => { if (db) await db.close(); });

test('dry run plans template exercises in a read-only transaction without writing', async () => {
  const statements = [];
  const recording = { async connect() { const client = await pool.connect();
    return { query(sql, params) { statements.push(sql); return client.query(sql, params); }, release() { client.release(); } }; } };
  const result = await storeTemplateExercises(recording, { connectiveType: 'negation', difficulty: 2 });
  assert.equal(result.stored, false);
  // neg-2b and neg-2d overlap formal test items (decision C1); neg-2a, neg-2c, neg-2e give 2 + 4 + 2 items.
  assert.equal(result.selected.length, 8);
  assert.deepEqual(result.excludedTemplates.map(e => e.templateId), ['neg-2b', 'neg-2d']);
  assert.ok(!result.selected.some(e => ['neg-2b', 'neg-2d'].includes(e.templateId)));
  assert.equal(await count(), 0);
  assert.match(statements[0], /READ ONLY/);
  assert.ok(!statements.some(sql => /INSERT|LOCK TABLE/i.test(sql)));
  assert.equal(statements.at(-1), 'ROLLBACK');
  // The database itself refuses writes inside that transaction mode.
  await pool.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await assert.rejects(pool.query(`INSERT INTO reserved_test_items VALUES ('x','{}','x')`), /read-only/);
  await pool.query('ROLLBACK');
});

test('Level 2 cells whose original templates all overlap test items offer only the proposed remediation templates', async () => {
  // All four original templates in each cell are excluded by decision C1.
  const expected = { disjunction: [['or-2e'], 4], implication: [['imp-2e', 'imp-2f'], 6], biconditional: [['iff-2e'], 4] };
  for (const [connectiveType, [templateIds, items]] of Object.entries(expected)) {
    const result = await storeTemplateExercises(pool, { connectiveType, difficulty: 2 });
    assert.equal(result.excludedTemplates.length, 4);
    assert.deepEqual([...new Set(result.selected.map(e => e.templateId))].sort(), templateIds);
    assert.equal(result.selected.length, items);
    assert.ok(result.selected.every(e => e.source === 'remediation-proposed'));
  }
  assert.equal(await count(), 0);
});

test('written items use evaluator answers, template provenance, and skip reserved test items', async () => {
  // A reserved test item and a renamed copy of it must never become practice.
  await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3)',
    [JSON.stringify(parseFormula('p→(q∧r)')), JSON.stringify({ p: true, q: true, r: false }), 'test']);
  const result = await storeTemplateExercises(pool, { connectiveType: 'implication', difficulty: 3, dryRun: false });
  assert.equal(result.stored, true);
  // 32 items minus the reserved task and its operand-swapped mirror (q∧r with q=F, r=T).
  assert.equal(result.selected.length, 30);
  const imp3a = result.selected.filter(e => e.templateId === 'imp-3a' && e.variableAssignment.p && e.variableAssignment.q !== e.variableAssignment.r);
  assert.deepEqual(imp3a, []);
  assert.match(result.skippedItems[0].reason, /duplicates/);
  assert.ok(result.skippedItems.some(s => /reserved test item/.test(s.reason)));
  const rows = (await pool.query(`SELECT * FROM exercises WHERE target_connective='implication'`)).rows;
  assert.equal(rows.length, 30);
  for (const row of rows) {
    assert.match(row.version, /^template-v1:imp-3[a-d]$/);
    assert.equal(row.difficulty_level, 3);
    assert.equal(row.correct_value, evaluateFormula(parseFormula(row.formula), row.variable_assignment).correctValue);
  }
  assert.equal((await pool.query('SELECT count(*) FROM ai_generation_logs')).rows[0].count, 0);
  const renamed = await storeExerciseCandidate(pool, { candidate: { formula: 'a → (b ∧ c)', variableAssignment: { a: true, b: true, c: false },
    proposedCorrectValue: false }, connectiveType: 'implication', difficulty: 3, promptVersion: 'test' });
  assert.equal(renamed.stored, false);
  assert.equal(renamed.evidence.duplicateItem, true);
});

test('limit covers distinct structures first and reruns add no duplicates', async () => {
  const first = await storeTemplateExercises(pool, { connectiveType: 'conjunction', difficulty: 3, limit: 3, dryRun: false });
  assert.equal(first.selected.length, 3);
  assert.equal(first.selectedStructureCount, 3);
  const before = await count();
  const rest = await storeTemplateExercises(pool, { connectiveType: 'conjunction', difficulty: 3, dryRun: false });
  assert.equal(rest.selected.length, 21);
  assert.equal(rest.skippedItems.length, 3);
  assert.equal(await count(), before + 21);
  const again = await storeTemplateExercises(pool, { connectiveType: 'conjunction', difficulty: 3, dryRun: false });
  assert.equal(again.status, 'unavailable');
  assert.equal(again.stored, false);
  assert.equal(await count(), before + 21);
  await assert.rejects(storeTemplateExercises(pool, { connectiveType: 'conjunction', difficulty: 3, limit: 0 }), TypeError);
});

test('stored template items are served by the catalog with matching difficulty', async () => {
  await storeTemplateExercises(pool, { connectiveType: 'disjunction', difficulty: 1, dryRun: false });
  const catalog = await createRepositories(pool).exerciseCatalog.listValidated();
  const level1 = catalog.filter(e => e.targetConnective === 'disjunction' && e.difficultyLevel === 1);
  assert.deepEqual(level1.map(e => e.formula), ['p∨p', 'p∨p']);
  for (const e of catalog) assert.equal(exerciseView(e).difficultyLevel, e.difficultyLevel);
  assert.ok(!catalog.some(e => e.formula === 'p→(q∧r)' && e.variableAssignment.p && e.variableAssignment.q && !e.variableAssignment.r));
  // No template excluded by decision C1 was ever written.
  const excludedRows = await pool.query('SELECT count(*)::int n FROM exercises WHERE version = ANY($1)',
    [TEST_OVERLAP_EXCLUDED.map(id => `template-v1:${id}`)]);
  assert.equal(excludedRows.rows[0].n, 0);
});

async function freshPool() {
  const fresh = new PGlite();
  const p = { async query(sql, params) { return params ? fresh.query(sql, params) : (await fresh.exec(sql)).at(-1); },
    async connect() { return { query: p.query, release() {} }; }, close: () => fresh.close() };
  await migrate(p);
  return p;
}

test('full catalog population: dry run, write, verified rows, idempotent rerun', async () => {
  const p = await freshPool();
  try {
    const rows = async () => (await p.query('SELECT * FROM exercises')).rows;
    // The two manual fixtures match excluded templates (and-2b, imp-2a), so they no longer reduce the count.
    const plan = await populateTemplateCatalog(p);
    assert.equal(plan.mode, 'dry-run');
    assert.equal(plan.totalSelected, 178);  // 49 templates minus the 17 excluded by decision C1
    assert.equal((await rows()).length, 0);
    const written = await populateTemplateCatalog(p, { write: true });
    assert.deepEqual(written.cells.map(c => c.selected), plan.cells.map(c => c.selected));
    const stored = await rows();
    assert.equal(stored.length, 178);
    const keys = new Set();
    for (const row of stored) {
      const ast = parseFormula(row.formula);
      assert.equal(row.correct_value, evaluateFormula(ast, row.variable_assignment).correctValue);
      assert.equal(row.difficulty_level, classifyDifficulty(ast).level);
      assert.equal(row.target_connective, ast.type);
      keys.add(exerciseIdentity(ast, row.variable_assignment).item);
    }
    assert.equal(keys.size, stored.length);
    const rerun = await populateTemplateCatalog(p, { write: true });
    assert.equal(rerun.totalSelected, 0);
    assert.ok(rerun.cells.every(c => c.status === 'unavailable' && !c.stored));
    assert.equal((await rows()).length, 178);
  } finally { await p.close(); }
});

test('a failure mid-run keeps finished cells, rolls back the failing cell, and a rerun completes without duplicates', async () => {
  const p = await freshPool();
  try {
    let fail = true;
    const flaky = { async connect() {
      const client = await p.connect();
      return { release() {}, query(sql, params) {
        if (fail && /^\s*INSERT INTO exercises/.test(sql) && params?.[1]?.startsWith('template-v1:imp-')) throw new Error('simulated outage');
        return client.query(sql, params);
      } };
    } };
    await assert.rejects(populateTemplateCatalog(flaky, { write: true }), /simulated outage/);
    const byTarget = async () => Object.fromEntries((await p.query(
      'SELECT target_connective AS t, count(*)::int AS n FROM exercises GROUP BY target_connective')).rows.map(r => [r.t, r.n]));
    assert.deepEqual(await byTarget(), { negation: 36, conjunction: 34, disjunction: 30 });
    fail = false;
    const resumed = await populateTemplateCatalog(flaky, { write: true });
    assert.equal(resumed.totalSelected, 178 - 100);
    assert.equal(Object.values(await byTarget()).reduce((a, b) => a + b, 0), 178);
  } finally { await p.close(); }
});
