import { test, before, after } from 'node:test';
import { submitPretestFor } from '../fixtures/pretest.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createApp } from '../../src/app.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';

const secret = 'test-only-secret-at-least-32-bytes-account';
const password = 'a-long-enough-password';
let db, pool, server, base, exerciseId, nextIp = 1;
// Distinct trusted-proxy IPs keep the per-IP auth limits out of these tests' way.
async function request(path, { token, body, method = body ? 'POST' : 'GET' } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, { method, headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.0.0.${nextIp++}`,
    ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
async function account(email, extra = {}) {
  const registered = await request('/auth/register', { body: { email, password, ...extra } });
  assert.equal(registered.status, 201, JSON.stringify(registered.body));
  const login = await request('/auth/login', { body: { email, password } });
  return { id: registered.body.studentId, token: login.body.accessToken };
}

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  const repos = createRepositories(pool);
  const tokens = createJwtAuth({ secret });
  server = createApp({ ...repos, trustProxy: 1, authenticate: tokens.authenticate, authService: createAuthService({ students: repos.students, tokens }),
    feedbackProvider: { async generateFeedbackExplanation() { return { explanation: 'Negation flips a true value to false.' }; } } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  exerciseId = randomUUID();
  await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective) VALUES ($1,'v1','¬p',$2,false,'negation')`,
    [exerciseId, JSON.stringify({ p: true })]);
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (db) await db.close();
});

test('registration stores an optional name and school, and the old contract still works', async () => {
  const withName = await account('named@example.test', { fullName: '  Ana Reyes ', schoolSection: 'BSCS 1-A' });
  const profile = await request('/profile', { token: withName.token });
  assert.deepEqual(profile.body, { email: 'named@example.test', fullName: 'Ana Reyes', schoolSection: 'BSCS 1-A' });
  const plain = await account('plain@example.test');
  assert.deepEqual((await request('/profile', { token: plain.token })).body, { email: 'plain@example.test', fullName: null, schoolSection: null });
  for (const extra of [{ fullName: '<b>x</b>' }, { fullName: 'x'.repeat(101) }, { role: 'admin' }, { fullName: 42 }]) {
    assert.equal((await request('/auth/register', { body: { email: `bad${nextIp}@example.test`, password, ...extra } })).status, 400, JSON.stringify(extra));
  }
  // Login still accepts exactly email and password.
  assert.equal((await request('/auth/login', { body: { email: 'named@example.test', password, fullName: 'x' } })).status, 400);
});

test('the profile can be edited and the password changed only with the current password', async () => {
  const student = await account('change@example.test');
  const updated = await request('/profile', { token: student.token, method: 'PUT', body: { fullName: 'Ben Cruz', schoolSection: '' } });
  assert.deepEqual(updated.body, { email: 'change@example.test', fullName: 'Ben Cruz', schoolSection: null });
  assert.equal((await request('/profile', { token: student.token, method: 'PUT', body: { fullName: '' } })).status, 400);
  assert.equal((await request('/profile', { token: student.token, method: 'PUT', body: { fullName: 'X', email: 'x@y.z' } })).status, 400);
  const wrong = await request('/profile/password', { token: student.token, body: { currentPassword: 'not-the-password', newPassword: 'another-long-password' } });
  assert.deepEqual([wrong.status, wrong.body.error.code], [400, 'INVALID_CURRENT_PASSWORD']);
  assert.equal((await request('/profile/password', { token: student.token, body: { currentPassword: password, newPassword: 'short' } })).status, 400);
  assert.equal((await request('/profile/password', { token: student.token, body: { currentPassword: password, newPassword: 'another-long-password' } })).status, 200);
  assert.equal((await request('/auth/login', { body: { email: 'change@example.test', password } })).status, 401);
  assert.equal((await request('/auth/login', { body: { email: 'change@example.test', password: 'another-long-password' } })).status, 200);
});

test('password changes are rate limited per student', async () => {
  const student = await account('limit@example.test');
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await request('/profile/password', { token: student.token, body: { currentPassword: 'wrong-password-x', newPassword: 'another-long-password' } })).status);
  assert.deepEqual([statuses.slice(0, 10).every(s => s === 400), statuses[10]], [true, 429]);
});

test('the dashboard greets by name and suggests the next step, even during an active test', async () => {
  const student = await account('dash@example.test', { fullName: 'Cara Diaz' });
  await pool.query('INSERT INTO test_sets VALUES ($1,$2,$3,DEFAULT)', ['dash-pre', 'pretest',
    JSON.stringify([{ exerciseId, version: 'v1', formula: '¬p', variableAssignment: { p: true } }])]);
  const first = (await request('/dashboard', { token: student.token })).body;
  assert.equal(first.fullName, 'Cara Diaz');
  assert.deepEqual(first.nextAction, { action: 'take-pretest', label: 'Take the pre-test', to: '/tests' });
  assert.deepEqual(first.summary, { mastered: 0, total: 5, practiced: 0, tests: { pretest: false, posttest: false } });
  const started = await request('/tests/sessions', { token: student.token, body: { testSetId: 'dash-pre' } });
  assert.equal((await request('/progress', { token: student.token })).status, 409);
  const during = (await request('/dashboard', { token: student.token })).body;
  assert.deepEqual(during.nextAction.action, 'continue-test');
  assert.equal(during.nextAction.to, `/tests/sessions/${started.body.sessionId}`);
});

test('mistake review lists wrong answers with stored explanations, hides reserved items, and stays owner-scoped', async () => {
  const student = await account('history@example.test');
  const other = await account('other@example.test');
  await submitPretestFor(pool, student.id, other.id);   // practice opens after the pre-test
  const attempt = await request(`/exercises/${exerciseId}/attempts`, { token: student.token, body: { response: { finalValue: 'true', intermediateValues: [] } } });
  const explained = await request(`/attempts/${attempt.body.attemptId}/explanation`, { token: student.token, method: 'POST' });
  assert.equal(explained.body.status, 'generated');
  const history = (await request('/progress/history', { token: student.token })).body;
  assert.equal(history.mistakes.length, 1);
  const [m] = history.mistakes;
  assert.deepEqual({ answer: m.studentAnswer, correct: m.correctValue, explanation: m.explanation, connective: m.targetConnective },
    { answer: 'true', correct: false, explanation: 'Negation flips a true value to false.', connective: 'negation' });
  assert.ok(m.formulaTex.includes('\\neg'));
  assert.deepEqual(history.remediation.map(r => r.action), ['assign-practice']);
  assert.deepEqual((await request('/progress/history', { token: other.token })).body, { mistakes: [], remediation: [] });
  // Once the exercise is reserved for a test, it disappears from mistake review.
  const reservedId = randomUUID();
  await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective) VALUES ($1,'v1','p∧q',$2,false,'conjunction')`,
    [reservedId, JSON.stringify({ p: true, q: false })]);
  await request(`/exercises/${reservedId}/attempts`, { token: student.token, body: { response: { finalValue: 'true', intermediateValues: [] } } });
  assert.equal((await request('/progress/history', { token: student.token })).body.mistakes.length, 2);
  await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3)', [JSON.stringify(parseFormula('q∧p')), JSON.stringify({ p: true, q: false }), 'test']);
  const afterReserve = (await request('/progress/history', { token: student.token })).body.mistakes;
  assert.deepEqual(afterReserve.map(x => x.targetConnective), ['negation']);
});

test('students can rate a delivered explanation; ratings are validated and owner-scoped', async () => {
  const student = await account('rate@example.test');
  const other = await account('rate-other@example.test');
  await submitPretestFor(pool, student.id, other.id);
  const attempt = await request(`/exercises/${exerciseId}/attempts`, { token: student.token, body: { response: { finalValue: 'true', intermediateValues: [] } } });
  const path = `/attempts/${attempt.body.attemptId}/explanation/rating`;
  assert.equal((await request(path, { token: student.token, body: { rating: 'helpful' } })).status, 404);   // nothing delivered yet
  await request(`/attempts/${attempt.body.attemptId}/explanation`, { token: student.token, method: 'POST' });
  assert.deepEqual((await request(path, { token: student.token, body: { rating: 'helpful' } })).body, { attemptId: attempt.body.attemptId, rating: 'helpful' });
  assert.equal((await request(path, { token: student.token, body: { rating: 'not-helpful' } })).body.rating, 'not-helpful');
  for (const body of [{ rating: 'great' }, { rating: 'helpful', extra: 1 }, {}]) assert.equal((await request(path, { token: student.token, body })).status, 400);
  assert.equal((await request(path, { token: other.token, body: { rating: 'helpful' } })).status, 404);
  assert.equal((await request('/attempts/not-a-uuid/explanation/rating', { token: student.token, body: { rating: 'helpful' } })).status, 400);
  const stored = await pool.query('SELECT helpfulness FROM feedback_request_logs WHERE attempt_id=$1', [attempt.body.attemptId]);
  assert.deepEqual(stored.rows.map(r => r.helpfulness), ['not-helpful']);
});
