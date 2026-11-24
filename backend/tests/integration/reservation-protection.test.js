import { test, before, after } from 'node:test';
import { submitPretestFor } from '../fixtures/pretest.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createApp } from '../../src/app.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { storeTemplateExercises } from '../../src/persistence/store-template-exercises.js';
import { storeExerciseCandidate } from '../../src/persistence/store-exercise-candidate.js';

// Regression for the audited defect: template rows inserted first, then a test
// set reserves a renamed (or operand-swapped) copy. The exact-match check let
// the practice row through; the reservation identity must block it everywhere.
let db, pool, repos, server, base;
const student = randomUUID();
const reserve = (formula, assignment) => pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3)',
  [JSON.stringify(parseFormula(formula)), JSON.stringify(assignment), 'regression test set']);
const call = async (path, body) => {
  const res = await fetch(`${base}/api/v1${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
};
const answer = (id, finalValue, intermediateValues = []) => call(`/exercises/${id}/attempts`, { response: { finalValue, intermediateValues } });
const rowFor = async (version, assignment) => (await pool.query(
  'SELECT id FROM exercises WHERE version=$1 AND variable_assignment=$2::jsonb', [version, JSON.stringify(assignment)])).rows[0]?.id;

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  repos = createRepositories(pool);
  await pool.query('INSERT INTO students (id) VALUES ($1)', [student]);
  await submitPretestFor(pool, student);   // practice opens after the pre-test
  await storeTemplateExercises(pool, { connectiveType: 'negation', difficulty: 2, dryRun: false });
  server = createApp({ ...repos, feedbackProvider: {}, aboutFormulaNote: true, remediationTargeting: true,
    authenticate: (req, _res, next) => { req.auth = { studentId: student }; next(); } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (db) await db.close();
});

test('a renamed reservation added after population hides the practice row from listing, reads, attempts, and the note', async () => {
  const target = await rowFor('template-v1:neg-2c', { p: true, q: true });   // ¬(p∨q) {T,T}
  const earlier = await answer(target, 'false', [{ operationPath: '/operand', value: 'true' }]);
  assert.equal(earlier.status, 201);
  assert.equal((await call(`/attempts/${earlier.body.attemptId}/about-formula`)).body.status, 'available');

  await reserve('¬(b∨a)', { a: true, b: true });   // renamed and operand-swapped copy
  // The previous exact-match lookup does not see the renamed copy: this is the defect being fixed.
  const exact = await pool.query('SELECT 1 FROM reserved_test_items WHERE formula_key=$1 AND variable_assignment=$2::jsonb',
    [JSON.stringify(parseFormula('¬(p∨q)')), JSON.stringify({ p: true, q: true })]);
  assert.equal(exact.rows.length, 0);

  assert.ok(!(await repos.exerciseCatalog.listValidated()).some(e => e.id === target));
  assert.equal(await repos.exerciseReader.findById(target), null);
  assert.equal((await call('/exercises')).body.exercises.some(e => e.exerciseId === target), false);
  assert.equal((await call(`/exercises/${target}`)).status, 404);
  assert.equal((await answer(target, 'false')).status, 404);
  const note = await call(`/attempts/${earlier.body.attemptId}/about-formula`);
  assert.deepEqual(note.body, { attemptId: earlier.body.attemptId, status: 'not-applicable', about: null });
  // Other assignments of the same template are not reserved and stay available.
  const sibling = await rowFor('template-v1:neg-2c', { p: false, q: false });
  assert.ok((await repos.exerciseCatalog.listValidated()).some(e => e.id === sibling));
});

test('suggestions never include a renamed reserved item', async () => {
  const annotated = await rowFor('template-v1:neg-2c', { p: true, q: false });   // ¬(p∨q) = false
  let last;
  for (const value of ['true', 'true', 'false', 'true']) last = await answer(annotated, value, [{ operationPath: '/operand', value: 'true' }]);
  assert.equal(last.body.remediation.profile.type, 'persistent-misconception');
  const before = (await call(`/attempts/${last.body.attemptId}/practice-recommendations`)).body;
  assert.equal(before.status, 'targeted');
  const suggested = before.exercises.find(e => e.templateId === 'neg-2e');
  const row = (await pool.query('SELECT formula, variable_assignment FROM exercises WHERE id=$1', [suggested.exerciseId])).rows[0];
  // Reserve a renamed copy of exactly the suggested row.
  const renamed = row.formula.replaceAll('p', 'a');   // ¬¬¬p -> ¬¬¬a
  await reserve(renamed, { a: row.variable_assignment.p });
  const after = (await call(`/attempts/${last.body.attemptId}/practice-recommendations`)).body;
  assert.ok(after.exercises.length > 0);
  assert.equal(after.exercises.some(e => e.exerciseId === suggested.exerciseId), false);
});

test('population and AI-candidate storage skip renamed or operand-swapped copies of reserved items', async () => {
  await reserve('¬b∧¬a', { a: true, b: false });      // same task as ¬p∧¬q {T,F} and its mirror ¬p∧¬q {F,T}
  const plan = await storeTemplateExercises(pool, { connectiveType: 'conjunction', difficulty: 2 });   // dry run
  const andTF = plan.selected.filter(e => e.formula === '¬p∧¬q' && e.variableAssignment.p !== e.variableAssignment.q);
  assert.deepEqual(andTF, []);
  // One copy is also a renamed duplicate; the operand-swapped mirror is caught only by the reservation rule.
  const skipped = plan.skippedItems.filter(s => s.templateId === 'and-2d' && s.variableAssignment.p !== s.variableAssignment.q);
  assert.equal(skipped.length, 2);
  assert.ok(skipped.some(s => /reserved test item/.test(s.reason)));
  assert.equal((await pool.query(`SELECT count(*)::int n FROM exercises WHERE version LIKE 'template-v1:and-%'`)).rows[0].n, 0);
  const candidate = await storeExerciseCandidate(pool, { candidate: { formula: '¬x ∧ ¬y', variableAssignment: { x: true, y: false },
    proposedCorrectValue: false }, connectiveType: 'conjunction', difficulty: 2, promptVersion: 'test' });
  assert.equal(candidate.stored, false);
  assert.equal(candidate.evidence.reservedTestItem, true);
});

test('test mode still serves its reserved snapshot items', async () => {
  const reservedId = await rowFor('template-v1:neg-2c', { p: true, q: true });
  await pool.query('INSERT INTO test_sets VALUES ($1,$2,$3,DEFAULT)', ['reservation-fixture', 'pretest',
    JSON.stringify([{ exerciseId: reservedId, version: 'template-v1:neg-2c', formula: '¬(p∨q)', variableAssignment: { p: true, q: true } }])]);
  const started = await call('/tests/sessions', { testSetId: 'reservation-fixture' });
  assert.equal(started.status, 200);
  assert.equal(started.body.exercises[0].exerciseId, reservedId);
});
