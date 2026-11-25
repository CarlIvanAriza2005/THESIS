import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import { createApp, PRACTICE_PATHS } from '../../src/app.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { migrate } from '../../src/persistence/migrate.js';
import { createAssessmentService } from '../../src/application/services/assessment.service.js';

// Practice opens after the pre-test: every practice, feedback and AI endpoint refuses with
// 409 PRETEST_REQUIRED until this student has submitted a pre-test, without reading or
// writing anything or calling the AI provider. Consent, profile, dashboard, the progress
// summary and tests stay reachable; unknown routes still answer 404.
const student = '30000000-0000-4000-8000-000000000001';
const testItemId = '40000000-0000-4000-8000-000000000001', practiceId = '40000000-0000-4000-8000-000000000002';
let db, pool, server, base, token, legacyAttempt, aiCalls = 0;
async function request(method, path, body) {
  const r = await fetch(`${base}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}
const snapshot = async () => ({
  attempts: (await pool.query('SELECT id FROM attempts ORDER BY id')).rows,
  feedback: (await pool.query('SELECT id FROM feedback_request_logs ORDER BY id')).rows,
  progress: (await pool.query('SELECT * FROM student_connective_progress ORDER BY connective_type')).rows,
});
const blocked = () => [
  ['GET', '/exercises'], ['GET', `/exercises/${practiceId}`], ['GET', '/exercises/lessons'], ['GET', '/exercises/demo'],
  ['POST', `/exercises/${practiceId}/attempts`, { response: { finalValue: 'false', intermediateValues: [] } }],
  ['GET', `/attempts/${legacyAttempt}/diagnostics`], ['GET', `/attempts/${legacyAttempt}/about-formula`],
  ['GET', `/attempts/${legacyAttempt}/practice-recommendations`], ['POST', `/attempts/${legacyAttempt}/explanation`, {}],
  ['POST', `/attempts/${legacyAttempt}/explanation/rating`, { rating: 'helpful' }],
  ['GET', '/study-plan'], ['GET', '/progress/history'],
];

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); }, async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  await pool.query('INSERT INTO students (id) VALUES ($1)', [student]);
  await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective) VALUES
    ($1, 'lock-v1', '¬p', '{"p":true}', false, 'negation'), ($2, 'lock-v1', 'p ∧ q', '{"p":true,"q":false}', false, 'conjunction')`, [testItemId, practiceId]);
  await pool.query('INSERT INTO test_sets (id, kind, items) VALUES ($1, $2, $3)', ['pretest-lock', 'pretest',
    JSON.stringify([{ exerciseId: testItemId, version: 'lock-v1', formula: '¬p', variableAssignment: { p: true } }])]);
  const repositories = createRepositories(pool);
  // An attempt recorded before the lock existed: its feedback endpoints are locked too.
  legacyAttempt = (await createAssessmentService(repositories).submit({ studentId: student, exerciseId: practiceId,
    response: { finalValue: 'true', intermediateValues: [] } })).attemptId;
  const tokens = createJwtAuth({ secret: 'practice-lock-test-secret-with-more-than-32-bytes' });
  token = tokens.issue(student);
  server = createApp({ ...repositories, authenticate: tokens.authenticate, aboutFormulaNote: true, remediationTargeting: true, studyPlan: true,
    feedbackProvider: { async generateFeedbackExplanation() { aiCalls++; throw new Error('offline'); }, async generateExerciseVariant() { aiCalls++; throw new Error('offline'); } },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise(r => server.close(r)); if (db) await db.close(); });

test('the locked paths are exactly the practice, feedback and history routes', () => {
  assert.deepEqual([...PRACTICE_PATHS], ['/exercises', '/attempts', '/study-plan', '/progress/history']);
});

test('before the pre-test every practice endpoint refuses with 409 PRETEST_REQUIRED, writing and calling nothing', async () => {
  const baseline = await snapshot();
  for (const [method, path, body] of blocked()) {
    const r = await request(method, path, body);
    assert.equal(r.status, 409, `${method} ${path}`);
    assert.equal(r.body.error.code, 'PRETEST_REQUIRED', `${method} ${path}`);
  }
  assert.equal(aiCalls, 0);
  assert.deepEqual(await snapshot(), baseline);
});

test('before the pre-test consent, profile, dashboard, progress summary and tests stay reachable', async () => {
  for (const path of ['/research/consent', '/profile', '/progress', '/tests/sets', '/tests/active']) {
    assert.equal((await request('GET', path)).status, 200, path);
  }
  const dashboard = (await request('GET', '/dashboard')).body;
  assert.equal(dashboard.practiceOpen, false);
  assert.equal(dashboard.nextAction.action, 'take-pretest');
  assert.equal((await request('GET', '/no-such-route')).status, 404);
});

test('an unsubmitted pre-test keeps practice closed (the active-test guard answers first)', async () => {
  const started = await request('POST', '/tests/sessions', { testSetId: 'pretest-lock' });
  assert.equal(started.status, 200);
  const r = await request('GET', '/exercises');
  assert.equal(r.status, 409);
  assert.equal(r.body.error.code, 'TEST_ACTIVE');
});

test('after submitting the pre-test every practice endpoint opens', async () => {
  const session = (await request('POST', '/tests/sessions', { testSetId: 'pretest-lock' })).body;
  const submitted = await request('POST', `/tests/sessions/${session.sessionId}/submit`, { answers: session.exercises.map(e => ({
    exerciseId: e.exerciseId, response: { finalValue: 'false', intermediateValues: e.intermediateSteps.map(s => ({ operationPath: s.operationPath, value: 'false' })) } })) });
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  assert.equal((await request('GET', '/dashboard')).body.practiceOpen, true);
  assert.equal((await request('GET', '/exercises')).status, 200);
  assert.equal((await request('GET', `/exercises/${practiceId}`)).status, 200);
  const attempt = await request('POST', `/exercises/${practiceId}/attempts`, { response: { finalValue: 'false', intermediateValues: [] } });
  assert.equal(attempt.status, 201);
  for (const [method, path, body] of blocked()) {
    const r = await request(method, path, body);
    assert.notEqual(r.body?.error?.code, 'PRETEST_REQUIRED', `${method} ${path}`);
    assert.ok(r.status < 500, `${method} ${path}: ${r.status}`);
  }
  assert.equal((await request('GET', `/attempts/${attempt.body.attemptId}/diagnostics`)).status, 200);
  const demo = await request('GET', '/exercises/demo');
  assert.equal(demo.status, 200);
  assert.equal(demo.body.recorded, false);
  const lessons = await request('GET', '/exercises/lessons');
  assert.equal(lessons.status, 200);
  assert.deepEqual(lessons.body.cards.map(c => c.operation), ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
  assert.equal(lessons.body.version, 'lesson-cards-v2');
  for (const card of lessons.body.cards) for (const part of ['rule', 'truthTable', 'example', 'commonMistake']) assert.ok(card[part], `${card.operation}.${part}`);
});
