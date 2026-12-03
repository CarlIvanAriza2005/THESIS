import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { migrate } from '../../src/persistence/migrate.js';
import { loadAssessments } from '../../src/config/assessments.js';
import { poolOptions } from '../../src/persistence/pool.js';

// ASSESSMENTS=off (demonstration sessions): no test or CTA can be started, practice opens
// without the pre-test, and a test already in progress can still be finished.
const fresh = '31000000-0000-4000-8000-000000000001', midTest = '31000000-0000-4000-8000-000000000002';
const itemId = '41000000-0000-4000-8000-000000000001', practiceId = '41000000-0000-4000-8000-000000000002';
let db, tokens, repositories; const servers = [];
async function client(studentId, assessments) {
  const server = createApp({ ...repositories, authenticate: tokens.authenticate, assessments,
    feedbackProvider: { async generateFeedbackExplanation() { throw new Error('offline'); } } }).listen(0, '127.0.0.1');
  servers.push(server); await once(server, 'listening');
  return async (method, path, body) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method,
      headers: { Authorization: `Bearer ${tokens.issue(studentId)}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: await r.json() };
  };
}
before(async () => {
  db = new PGlite();
  const pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); }, async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  await pool.query('INSERT INTO students (id) VALUES ($1), ($2)', [fresh, midTest]);
  await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective) VALUES
    ($1, 'off-v1', '¬p', '{"p":true}', false, 'negation'), ($2, 'off-v1', 'p ∧ q', '{"p":true,"q":false}', false, 'conjunction')`, [itemId, practiceId]);
  await pool.query('INSERT INTO test_sets (id, kind, items) VALUES ($1, $2, $3)', ['pretest-off', 'pretest',
    JSON.stringify([{ exerciseId: itemId, version: 'off-v1', formula: '¬p', variableAssignment: { p: true } }])]);
  repositories = createRepositories(pool);
  tokens = createJwtAuth({ secret: 'assessments-off-test-secret-with-more-than-32-bytes' });
});
after(async () => { for (const s of servers) await new Promise(r => s.close(r)); await db?.close(); });

test('off: nothing can be started and practice is open', async () => {
  const request = await client(fresh, false);
  assert.deepEqual((await request('GET', '/tests/sets')).body, { testSets: [], posttestLocked: false });
  for (const [method, path, body] of [['POST', '/tests/sessions', { testSetId: 'pretest-off' }], ['GET', `/cta/${itemId}`]]) {
    const r = await request(method, path, body);
    assert.deepEqual([r.status, r.body.error.code], [409, 'ASSESSMENTS_OFF'], path);
  }
  const dashboard = (await request('GET', '/dashboard')).body;
  assert.equal(dashboard.practiceOpen, true);
  assert.equal(dashboard.assessmentsOff, true);
  assert.equal(dashboard.nextAction.action, 'start-practice');
  assert.equal((await request('GET', '/exercises')).status, 200);
  assert.equal((await request('POST', `/exercises/${practiceId}/attempts`, { response: { finalValue: 'false', intermediateValues: [] } })).status, 201);
});

test('off: a test already in progress stays closed to practice and can be finished', async () => {
  const on = await client(midTest, true), off = await client(midTest, false);
  const session = (await on('POST', '/tests/sessions', { testSetId: 'pretest-off' })).body;
  assert.equal((await off('GET', '/exercises')).body.error.code, 'TEST_ACTIVE');
  assert.equal((await off('GET', '/dashboard')).body.nextAction.action, 'continue-test');
  const submitted = await off('POST', `/tests/sessions/${session.sessionId}/submit`, { answers: session.exercises.map(e => ({
    exerciseId: e.exerciseId, response: { finalValue: 'false', intermediateValues: e.intermediateSteps.map(s => ({ operationPath: s.operationPath, value: 'false' })) } })) });
  assert.equal(submitted.status, 200);
  assert.equal((await off('GET', '/exercises')).status, 200);
});

test('on is the default and other values stop startup', async () => {
  assert.equal(loadAssessments({}), true);
  assert.equal(loadAssessments({ ASSESSMENTS: 'off' }), false);
  assert.throws(() => loadAssessments({ ASSESSMENTS: 'false' }));
  const request = await client('31000000-0000-4000-8000-000000000001', true);
  assert.equal((await request('GET', '/exercises')).body.error.code, 'PRETEST_REQUIRED');
  assert.equal('assessmentsOff' in (await request('GET', '/dashboard')).body, false);
});

test('database pool size is configurable within bounds', () => {
  assert.equal(poolOptions({ DATABASE_URL: 'x' }).max, 10);
  assert.equal(poolOptions({ DATABASE_URL: 'x', DB_POOL_MAX: '12' }).max, 12);
  for (const DB_POOL_MAX of ['0', '1.5', 'many']) assert.throws(() => poolOptions({ DATABASE_URL: 'x', DB_POOL_MAX }));
});
