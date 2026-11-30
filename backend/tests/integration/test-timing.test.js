import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { migrate } from '../../src/persistence/migrate.js';

// Optional per-question timing on test submission (migration 014): stored for research, never
// affecting scoring, validation or the response; old clients without it still submit.
const students = Array.from({ length: 4 }, () => randomUUID());
const ids = [randomUUID(), randomUUID()];
let db, pool, server, base, tokens;
const items = [{ exerciseId: ids[0], version: 'v', formula: '¬p', variableAssignment: { p: true } },
  { exerciseId: ids[1], version: 'v', formula: 'p → q', variableAssignment: { p: true, q: false } }];
async function request(who, method, path, body) {
  const r = await fetch(`${base}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${tokens.issue(who)}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}
// The same answers for everyone: item 1 right ('false'), item 2 wrong ('true').
const answersFor = session => session.exercises.map((e, i) => ({ exerciseId: e.exerciseId, response: { finalValue: i === 0 ? 'false' : 'true', intermediateValues: [] } }));
async function take(who, extra) {
  const session = (await request(who, 'POST', '/tests/sessions', { testSetId: 'pretest-timing' })).body;
  const submitted = await request(who, 'POST', `/tests/sessions/${session.sessionId}/submit`, { answers: answersFor(session), ...extra });
  return { session, submitted, results: (await request(who, 'GET', `/tests/sessions/${session.sessionId}/results`)).body };
}
const timingRows = async sessionId => (await pool.query(`SELECT position, active_ms, first_answer_ms, answer_changes, timing_version
  FROM test_response_timings WHERE session_id = $1 ORDER BY position`, [sessionId])).rows;

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); }, async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  for (const id of students) await pool.query('INSERT INTO students (id) VALUES ($1)', [id]);
  for (const [i, item] of items.entries()) await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective)
    VALUES ($1, 'v', $2, $3, $4, $5)`, [item.exerciseId, item.formula, JSON.stringify(item.variableAssignment), false, i ? 'implication' : 'negation']);
  await pool.query("INSERT INTO test_sets (id, kind, items) VALUES ('pretest-timing', 'pretest', $1)", [JSON.stringify(items)]);
  tokens = createJwtAuth({ secret: 'test-timing-secret-with-more-than-32-bytes-of-length' });
  server = createApp({ ...createRepositories(pool), authenticate: tokens.authenticate, feedbackProvider: {} }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise(r => server.close(r)); if (db) await db.close(); });

test('migration 014 creates test_response_timings with range checks', async () => {
  const { rows } = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'test_response_timings' ORDER BY ordinal_position");
  assert.deepEqual(rows.map(r => r.column_name), ['session_id', 'position', 'active_ms', 'first_answer_ms', 'answer_changes', 'timing_version', 'recorded_at']);
  assert.ok((await pool.query("SELECT 1 FROM schema_migrations WHERE name = '014_test_response_timings.sql'")).rows.length === 1);
});

test('with timing, without timing (old client) and with malformed timing: same status, response and score', async () => {
  const timed = await take(students[0], { timing: [
    { position: 0, activeMs: 4200, firstAnswerMs: 1800, answerChanges: 1 },
    { position: 1, activeMs: 9100, firstAnswerMs: null, answerChanges: 0 }] });
  const old = await take(students[1], {});
  const malformed = await take(students[2], { timing: [{ position: 0, activeMs: 'slow' }, { position: 7, activeMs: 1, firstAnswerMs: 1, answerChanges: 0 },
    { position: 1, activeMs: 50, firstAnswerMs: 10, answerChanges: 3 }] });
  const notArray = await take(students[3], { timing: { anything: true } });
  for (const run of [timed, old, malformed, notArray]) {
    assert.equal(run.submitted.status, 200, JSON.stringify(run.submitted.body));
    assert.deepEqual(Object.keys(run.submitted.body).sort(), ['resultsUrl', 'sessionId', 'status'], 'timing is not echoed');
    assert.deepEqual([run.results.correct, run.results.total], [1, 2], 'timing never changes the score');
    assert.deepEqual(Object.keys(run.results).sort(), ['converted', 'correct', 'kind', 'sessionId', 'status', 'submittedAt', 'testSetId', 'total'], 'no timing in results');
  }
  assert.deepEqual(await timingRows(timed.session.sessionId), [
    { position: 0, active_ms: 4200, first_answer_ms: 1800, answer_changes: 1, timing_version: 'test-timing-v1' },
    { position: 1, active_ms: 9100, first_answer_ms: null, answer_changes: 0, timing_version: 'test-timing-v1' }]);
  assert.deepEqual(await timingRows(old.session.sessionId), []);
  assert.deepEqual((await timingRows(malformed.session.sessionId)).map(r => [r.position, r.answer_changes]), [[1, 3]]);
  assert.deepEqual(await timingRows(notArray.session.sessionId), []);
  // The stored responses are identical with and without timing.
  const responses = async s => (await pool.query('SELECT position, response, diagnostic FROM test_responses WHERE session_id = $1 ORDER BY position', [s])).rows;
  assert.deepEqual(await responses(timed.session.sessionId), await responses(old.session.sessionId));
});

test('timing never relaxes validation: an incomplete submission is still refused and stores nothing', async () => {
  const who = randomUUID();
  await pool.query('INSERT INTO students (id) VALUES ($1)', [who]);
  const session = (await request(who, 'POST', '/tests/sessions', { testSetId: 'pretest-timing' })).body;
  const r = await request(who, 'POST', `/tests/sessions/${session.sessionId}/submit`, { answers: answersFor(session).slice(0, 1),
    timing: [{ position: 0, activeMs: 10, firstAnswerMs: 5, answerChanges: 0 }] });
  assert.equal(r.status, 400);
  assert.deepEqual(await timingRows(session.sessionId), []);
  const extra = await request(who, 'POST', `/tests/sessions/${session.sessionId}/submit`, { answers: answersFor(session), other: 1 });
  assert.equal(extra.status, 400, 'unknown fields other than timing are still refused');
});

test('if timing cannot be stored (e.g. migration 014 missing), the submission still succeeds unchanged', async () => {
  const who = randomUUID();
  await pool.query('INSERT INTO students (id) VALUES ($1)', [who]);
  await pool.query('ALTER TABLE test_response_timings RENAME TO test_response_timings_off');
  try {
    const run = await take(who, { timing: [{ position: 0, activeMs: 10, firstAnswerMs: 5, answerChanges: 0 }] });
    assert.equal(run.submitted.status, 200, JSON.stringify(run.submitted.body));
    assert.deepEqual([run.results.correct, run.results.total], [1, 2]);
  } finally { await pool.query('ALTER TABLE test_response_timings_off RENAME TO test_response_timings'); }
});
