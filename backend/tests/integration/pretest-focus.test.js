import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { migrate } from '../../src/persistence/migrate.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';

// "Where to focus": GET /tests/focus returns per-operation counts and mistake codes from the
// submitted pre-test and nothing item-level (the post-test reuses the same formulas).
const student = '50000000-0000-4000-8000-000000000001';
const items = [   // formula, assignment, the student's pre-test answer
  ['¬p', { p: true }, 'true'],           // wrong: NEG_TRUE_NOT_INVERTED
  ['¬p', { p: false }, 'true'],          // right
  ['p ∧ q', { p: true, q: true }, 'true'],
  ['p ∨ q', { p: false, q: false }, 'false'],
  ['p → q', { p: true, q: false }, 'true'],    // wrong: IMP_COUNTEREXAMPLE_ACCEPTED
  ['p → q', { p: false, q: true }, 'false'],   // wrong: IMP_TRUE_CASE_REJECTED
  ['p ↔ q', { p: true, q: true }, 'true'],
].map(([formula, variableAssignment, answer]) => ({ exerciseId: randomUUID(), version: 'focus-v1', formula, variableAssignment, answer }));
const exposing = randomUUID(), notExposing = randomUUID(), otherOperation = randomUUID();
let db, pool, server, base, token;
async function request(method, path, body) {
  const r = await fetch(`${base}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}
async function takeTest(kind, answerOf) {
  const session = (await request('POST', '/tests/sessions', { testSetId: `${kind}-focus` })).body;
  const answers = session.exercises.map(e => ({ exerciseId: e.exerciseId, response: { finalValue: answerOf(e), intermediateValues: [] } }));
  const submitted = await request('POST', `/tests/sessions/${session.sessionId}/submit`, { answers });
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  return session.sessionId;
}
const itemOf = e => items.find(i => i.exerciseId === e.exerciseId);
const correctAnswer = e => String(evaluateFormula(parseFormula(itemOf(e).formula), itemOf(e).variableAssignment).correctValue);
const expectedAreas = [
  { operation: 'implication', correct: 0, total: 2, mistake: 'IMP_TRUE_CASE_REJECTED' },   // tie with the counterexample: engine order
  { operation: 'negation', correct: 1, total: 2, mistake: 'NEG_TRUE_NOT_INVERTED' },
  { operation: 'conjunction', correct: 1, total: 1, mistake: null },
  { operation: 'disjunction', correct: 1, total: 1, mistake: null },
  { operation: 'biconditional', correct: 1, total: 1, mistake: null },
];

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); }, async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  await pool.query('INSERT INTO students (id) VALUES ($1)', [student]);
  for (const item of items) await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective)
    VALUES ($1, 'focus-v1', $2, $3, false, 'negation')`, [item.exerciseId, item.formula, JSON.stringify(item.variableAssignment)]);
  const snapshot = JSON.stringify(items.map(({ answer, ...item }) => item));
  for (const kind of ['pretest', 'posttest']) await pool.query('INSERT INTO test_sets (id, kind, items) VALUES ($1, $2, $3)', [`${kind}-focus`, kind, snapshot]);
  // Practice catalog: one implication item that can reveal IMP_TRUE_CASE_REJECTED (q → p is true
  // here), one that cannot (only the counterexample), and one for another operation.
  await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level) VALUES
    ($1, 'practice-v1', 'q → p', '{"p":true,"q":true}', true, 'implication', 1),
    ($2, 'practice-v1', 'q → p', '{"p":false,"q":true}', false, 'implication', 1),
    ($3, 'practice-v1', 'q ∧ p', '{"p":true,"q":true}', true, 'conjunction', 1)`, [exposing, notExposing, otherOperation]);
  const tokens = createJwtAuth({ secret: 'pretest-focus-test-secret-with-more-than-32-bytes' });
  token = tokens.issue(student);
  server = createApp({ ...createRepositories(pool), authenticate: tokens.authenticate, feedbackProvider: {} }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise(r => server.close(r)); if (db) await db.close(); });

test('before the pre-test: no focus areas, and practice suggestions are locked', async () => {
  assert.deepEqual((await request('GET', '/tests/focus')).body, { status: 'no-pretest', areas: [] });
  assert.equal((await request('GET', '/dashboard')).body.focus, null);
  const locked = await request('GET', '/exercises/focus?operation=implication&mistake=IMP_TRUE_CASE_REJECTED');
  assert.equal(locked.status, 409); assert.equal(locked.body.error.code, 'PRETEST_REQUIRED');
});

test('during a test the focus endpoint refuses and the dashboard shows none', async () => {
  await request('POST', '/tests/sessions', { testSetId: 'pretest-focus' });
  const during = await request('GET', '/tests/focus');
  assert.equal(during.status, 409); assert.equal(during.body.error.code, 'TEST_ACTIVE');
  assert.equal((await request('GET', '/dashboard')).body.focus, null);
});

test('after the pre-test: weakest first, mistake codes mapped, and nothing item-level in the response', async () => {
  await takeTest('pretest', e => itemOf(e).answer);
  const focus = await request('GET', '/tests/focus');
  assert.equal(focus.status, 200);
  assert.deepEqual(focus.body, { status: 'available', areas: expectedAreas });
  // Response shape: exactly these keys, numbers and codes only.
  assert.deepEqual(Object.keys(focus.body).sort(), ['areas', 'status']);
  for (const area of focus.body.areas) assert.deepEqual(Object.keys(area).sort(), ['correct', 'mistake', 'operation', 'total']);
  const text = JSON.stringify(focus.body);
  assert.doesNotMatch(text, /\btrue\b|\bfalse\b/, 'no truth values or answers');
  for (const item of items) { assert.ok(!text.includes(item.exerciseId)); assert.ok(!text.includes(item.formula)); }
  assert.doesNotMatch(text, /formula|position|exercise|answer|correctValue|variableAssignment|session|"p"|"q"/i);
  assert.deepEqual((await request('GET', '/dashboard')).body.focus, expectedAreas);
});

test('practice suggestions: the operation\'s exercises that reveal the mistake; requests are validated', async () => {
  const picked = await request('GET', '/exercises/focus?operation=implication&mistake=IMP_TRUE_CASE_REJECTED');
  assert.equal(picked.status, 200);
  assert.deepEqual(picked.body, { operation: 'implication', mistake: 'IMP_TRUE_CASE_REJECTED', exercises: [{ exerciseId: exposing, difficultyLevel: 1 }] });
  assert.deepEqual((await request('GET', '/exercises/focus?operation=implication')).body, { operation: 'implication', mistake: null, exercises: [] });
  for (const query of ['operation=implication&mistake=NEG_TRUE_NOT_INVERTED', 'operation=nonsense', 'operation=implication&mistake=MADE_UP', '']) {
    assert.equal((await request('GET', `/exercises/focus?${query}`)).status, 400, query);
  }
  // Suggestions only: the whole library stays open, every operation included.
  const all = (await request('GET', '/exercises')).body.exercises.map(e => e.exerciseId);
  for (const id of [exposing, notExposing, otherOperation]) assert.ok(all.includes(id));
});

test('the post-test: results are unchanged in shape, focus stays from the pre-test, and the dashboard drops it', async () => {
  const preResults = (await request('GET', '/tests/sessions/' + (await pool.query(`SELECT id FROM test_sessions WHERE kind='pretest'`)).rows[0].id + '/results')).body;
  const post = await takeTest('posttest', correctAnswer);   // every final answer right
  const postResults = (await request('GET', `/tests/sessions/${post}/results`)).body;
  const keys = ['converted', 'correct', 'kind', 'sessionId', 'status', 'submittedAt', 'testSetId', 'total'];
  assert.deepEqual(Object.keys(postResults).sort(), keys);
  assert.deepEqual(Object.keys(preResults).sort(), keys);
  assert.equal(postResults.total, items.length);
  assert.equal(postResults.correct, items.length, 'scored on final answers exactly as before');
  assert.deepEqual((await request('GET', '/tests/focus')).body, { status: 'available', areas: expectedAreas });
  assert.equal((await request('GET', '/dashboard')).body.focus, null);
});
