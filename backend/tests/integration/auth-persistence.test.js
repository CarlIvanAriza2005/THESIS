import { storeExerciseCandidate } from '../../src/persistence/store-exercise-candidate.js';
import { submitPretestFor } from '../fixtures/pretest.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { migrate } from '../../src/persistence/migrate.js';

const secret = 'test-only-secret-at-least-32-bytes-persistence';
const exerciseId = '20000000-0000-4000-8000-000000000001';
const password = 'test-password-long-enough';
let db, pool, repositories, server, base, alice, bob;
async function request(path, { token, body, method = body ? 'POST' : 'GET' } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: await res.json(), location: res.headers.get('location') };
}
async function account(email) {
  const registered = await request('/auth/register', { body: { email, password } });
  assert.equal(registered.status, 201);
  await submitPretestFor(pool, registered.body.studentId);   // practice opens after the pre-test
  const login = await request('/auth/login', { body: { email, password } });
  assert.equal(login.status, 200);
  return { id: registered.body.studentId, token: login.body.accessToken };
}
before(async () => {
  db = new PGlite();
  // SQL runs in embedded PostgreSQL, not a mocked repository. Tests are sequential.
  pool = {
    async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; },
  };
  await migrate(pool);
  repositories = createRepositories(pool);
  const tokens = createJwtAuth({ secret });
  const app = createApp({ ...repositories, feedbackProvider: { async generateFeedbackExplanation() { throw new Error('offline'); } }, reviewedFeedback: { AND_FALSE_OPERAND_ACCEPTED: 'Reviewed test fixture: both operands must be true.' }, authenticate: tokens.authenticate,
    authService: createAuthService({ students: repositories.students, tokens }) });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  await pool.query('INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective) VALUES ($1,$2,$3,$4,$5,$6)',
    [exerciseId, 'v1', 'p ∧ ¬q', JSON.stringify({ p: true, q: true }), false, 'conjunction']);
  alice = await account('alice@example.test');
  bob = await account('bob@example.test');
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (db) await db.close();
});

test('registration hashes credentials and login validates password', async () => {
  const { rows } = await pool.query('SELECT password_hash FROM students WHERE id = $1', [alice.id]);
  assert.match(rows[0].password_hash, /^\$2[aby]\$12\$/);
  assert.notEqual(rows[0].password_hash, password);
  assert.equal((await request('/auth/login', { body: { email: 'alice@example.test', password: 'wrong-password-long' } })).status, 401);
  assert.equal((await request('/auth/login', { body: { email: 'absent@example.test', password } })).status, 401);
  assert.equal((await request('/auth/register', { body: { email: 'ALICE@example.test', password } })).status, 409);
  assert.equal((await request('/auth/register', { body: { email: 'x@example.test', password: 'x'.repeat(73) } })).status, 400);
});

test('POST commits owned attempt and violations; GET returns the contract body', async () => {
  const submitted = await request(`/exercises/${exerciseId}/attempts`, { token: alice.token, body: {
    response: { finalValue: 'true', intermediateValues: [{ operationPath: '/right', value: 'false' }] },
  } });
  assert.equal(submitted.status, 201);
  assert.equal(submitted.location, submitted.body.diagnosticUrl);
  assert.deepEqual(Object.keys(submitted.body).sort(), ['attemptId','exerciseId','exerciseVersion','responseStatus','isCorrect','diagnosticUrl','submittedAt','targetConnective','difficultyLevel','currentDifficulty','consecutiveFailures','mastery','remediation'].sort());
  const retrieved = await request(`/attempts/${submitted.body.attemptId}/diagnostics`, { token: alice.token });
  assert.equal(retrieved.status, 200);
  assert.deepEqual(Object.keys(retrieved.body).sort(), ['attemptId','exerciseId','exerciseVersion','responseStatus','isCorrect','correctValue','ruleVersion','violations','targetConnective','difficultyLevel','currentDifficulty','consecutiveFailures','mastery','remediation'].sort());
  assert.equal(retrieved.body.violations[0].violationIdentifier, 'AND_FALSE_OPERAND_ACCEPTED');
  const { rows } = await pool.query('SELECT student_id, submitted_response FROM attempts WHERE id=$1', [submitted.body.attemptId]);
  assert.equal(rows[0].student_id, alice.id);
  assert.equal(rows[0].submitted_response.finalValue, 'true');
  assert.equal((await request(`/attempts/${submitted.body.attemptId}/diagnostics`, { token: bob.token })).status, 404);
  assert.equal((await request(`/attempts/${randomUUID()}/diagnostics`, { token: alice.token })).status, 404);
});

test('null intermediate and null final retain response semantics after persistence', async () => {
  for (const finalValue of ['true', null]) {
    const submitted = await request(`/exercises/${exerciseId}/attempts`, { token: alice.token, body: {
      response: { finalValue, intermediateValues: [{ operationPath: '/right', value: null }] },
    } });
    assert.equal(submitted.status, 201);
    const { body } = await request(`/attempts/${submitted.body.attemptId}/diagnostics`, { token: alice.token });
    assert.deepEqual(body.violations, []);
    assert.equal(body.responseStatus, finalValue === null ? 'missing' : 'evaluated');
    assert.equal(body.isCorrect, finalValue === null ? null : false);
  }
});

test('missing, forged, expired, wrong-audience and wrong-algorithm tokens fail', async () => {
  const options = { subject: alice.id, issuer: 'logic-remediation', audience: 'logic-students' };
  const invalid = [undefined, 'not-a-token',
    jwt.sign({}, 'wrong-signing-secret', { ...options, expiresIn: '15m' }),
    jwt.sign({}, secret, { ...options, expiresIn: -1 }),
    jwt.sign({}, secret, { ...options, audience: 'other', expiresIn: '15m' }),
    jwt.sign({}, secret, { ...options, issuer: 'other', expiresIn: '15m' }),
    jwt.sign({}, secret, { ...options, algorithm: 'HS384', expiresIn: '15m' }),
    jwt.sign({}, secret, options),
  ];
  for (const token of invalid) assert.equal((await request(`/attempts/${randomUUID()}/diagnostics`, { token })).status, 401);
});

test('malformed response and forged student ID are rejected without writes', async () => {
  const before = await pool.query('SELECT count(*) FROM attempts');
  const result = await request(`/exercises/${exerciseId}/attempts`, { token: alice.token,
    body: { studentId: bob.id, response: { finalValue: 'true', intermediateValues: [] } } });
  assert.equal(result.status, 400);
  assert.deepEqual((await pool.query('SELECT count(*) FROM attempts')).rows, before.rows);
});

test('violation insert failure rolls back the entire attempt transaction', async () => {
  const attemptId = randomUUID();
  await assert.rejects(repositories.attempts.save({ studentId: alice.id, response: {}, diagnostic: {
    attemptId, exerciseId, responseStatus: 'evaluated', correctValue: false, isCorrect: false, ruleVersion: 'v1',
    violations: [{ violationIdentifier: 'NOT_ALLOWED', evidence: {} }],
  } }));
  assert.equal((await pool.query('SELECT id FROM attempts WHERE id=$1', [attemptId])).rows.length, 0);
});

test('migration ledger makes repeat application safe', async () => {
  await migrate(pool);
  assert.equal((await pool.query('SELECT name FROM schema_migrations')).rows.length, 15);   // 001-015
});

test('stateful sequence drops difficulty, advances retry, reaches and loses mastery with owner isolation', async () => {
  const id = randomUUID();
  await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective)
    VALUES ($1,'sequence-v1','p & q',$2,false,'disjunction')`, [id, JSON.stringify({ p: true, q: false })]);
  // Deliberately different target from root/violation: attribution is pre-assigned.
  const submit = (finalValue, token = alice.token) => request(`/exercises/${id}/attempts`, {
    token, body: { response: { finalValue, intermediateValues: [] } },
  });
  const results = [];
  for (const value of ['true', 'true', null, 'true', 'false', 'false', 'false', 'false']) {
    const response = await submit(value);
    assert.equal(response.status, 201);
    results.push(response.body);
  }
  assert.deepEqual(results.slice(0, 4).map(r => r.consecutiveFailures), [1, 2, 2, 3]);
  assert.deepEqual(results.slice(0, 4).map(r => r.currentDifficulty), [2, 2, 2, 1]);
  assert.equal(results[0].remediation.action, 'assign-practice');
  assert.equal(results[2].remediation.action, 'no-action');
  assert.equal(results[2].mastery.scoredCount, 2);
  assert.equal(results[3].remediation.action, 'drop-difficulty');
  assert.equal(results[4].remediation.action, 'advance');
  assert.equal(results[4].consecutiveFailures, 0);
  assert.equal(results[4].currentDifficulty, 1);
  assert.equal(results[4].difficultyLevel, 2);
  assert.equal(results[6].mastery.status, 'not-mastered');
  assert.equal(results[7].mastery.status, 'mastered');
  assert.equal(results[7].mastery.accuracy, 0.8);
  for (const result of results) assert.equal(result.targetConnective, 'disjunction');
  await submit('true');
  const lost = await submit('true');
  assert.equal(lost.body.mastery.status, 'not-mastered');
  assert.equal(lost.body.mastery.accuracy, 0.6);
  const other = await submit('false', bob.token);
  assert.equal(other.body.mastery.scoredCount, 1);
  assert.equal(other.body.currentDifficulty, 2);
  const snapshot = await request(`/attempts/${results[7].attemptId}/diagnostics`, { token: alice.token });
  assert.deepEqual(snapshot.body.mastery, results[7].mastery);
  const state = await pool.query(`SELECT * FROM student_connective_progress WHERE student_id=$1 AND connective_type='disjunction'`, [alice.id]);
  assert.equal(state.rows[0].mastery_status, 'not-mastered');
  assert.equal(state.rows[0].consecutive_failures, 2);
  const unrelated = await pool.query(`SELECT count(*) FROM attempts WHERE student_id=$1 AND target_connective='disjunction'`, [bob.id]);
  assert.equal(Number(unrelated.rows[0].count), 1);
});

test('progress persistence failure rolls back attempt, violations and progress', async () => {
  const id = randomUUID();
  const before = await pool.query('SELECT * FROM student_connective_progress WHERE student_id=$1', [alice.id]);
  await assert.rejects(repositories.attempts.save({ studentId: alice.id, response: {},
    targetConnective: 'conjunction', difficultyLevel: 2,
    diagnostic: { attemptId: id, exerciseId, responseStatus: 'evaluated', correctValue: false,
      isCorrect: false, ruleVersion: 'rules-v1', violations: [{ violationIdentifier: 'AND_FALSE_OPERAND_ACCEPTED', evidence: {} }] },
    // Reach the SQL update, then violate the difficulty constraint.
    updateProgress() { return { currentDifficulty: 99, consecutiveFailures: 1, mastery: { status: 'not-mastered' } }; },
  }));
  assert.equal((await pool.query('SELECT id FROM attempts WHERE id=$1', [id])).rows.length, 0);
  assert.equal((await pool.query('SELECT id FROM violation_records WHERE attempt_id=$1', [id])).rows.length, 0);
  assert.deepEqual((await pool.query('SELECT * FROM student_connective_progress WHERE student_id=$1', [alice.id])).rows, before.rows);
});

test('missing target or inconsistent stored difficulty rejects before persistence', async () => {
  for (const [target, difficulty] of [[null, null], ['negation', 3]]) {
    const id = randomUUID();
    await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level)
      VALUES ($1,'bad-metadata','!q',$2,true,$3,$4)`, [id, JSON.stringify({ q: false }), target, difficulty]);
    const result = await request(`/exercises/${id}/attempts`, { token: alice.token,
      body: { response: { finalValue: 'true', intermediateValues: [] } } });
    assert.equal(result.status, 500);
    assert.equal(result.body.error.code, 'INTERNAL_ERROR');
    assert.equal((await pool.query('SELECT id FROM attempts WHERE exercise_id=$1', [id])).rows.length, 0);
  }
});

test('candidate catalog storage validates, tags provenance, and rejects duplicates and wrong answers', async () => {
  // '!q' {q:false} already exists from the metadata test; a renamed copy would be a duplicate.
  const candidate = { formula: '!catalogvar', variableAssignment: { catalogvar: true }, proposedCorrectValue: false };
  const input = { candidate, connectiveType: 'negation', difficulty: 1, promptVersion: 'exercise-prompt-v3' };
  const saved = await storeExerciseCandidate(pool, input);
  assert.equal(saved.stored, true);
  const row = (await pool.query('SELECT * FROM exercises WHERE id=$1', [saved.exerciseId])).rows[0];
  assert.equal(row.target_connective, 'negation');
  assert.equal(row.difficulty_level, 1);
  const log = (await pool.query('SELECT * FROM ai_generation_logs WHERE exercise_id=$1', [saved.exerciseId])).rows[0];
  assert.equal(log.payload.expertReviewed, false);
  assert.equal(log.validation_status, 'passed');
  assert.equal((await storeExerciseCandidate(pool, input)).stored, false);
  assert.equal((await storeExerciseCandidate(pool, { ...input, candidate: { formula: '!renamed', variableAssignment: { renamed: false }, proposedCorrectValue: true } })).evidence.duplicateItem, true);
  assert.equal((await storeExerciseCandidate(pool, { ...input, candidate: { ...candidate, formula: '!other', variableAssignment: { other: false }, proposedCorrectValue: false } })).stored, false);
});

test('exercise display omits answers and feedback is owner scoped with reviewed fallback', async () => {
  const exercise = await request(`/exercises/${exerciseId}`, { token: alice.token });
  assert.equal(exercise.status, 200);
  assert.equal(Object.hasOwn(exercise.body, 'correctValue'), false);
  assert.equal(exercise.body.intermediateSteps[0].operationPath, '/right');
  assert.equal(Object.hasOwn(exercise.body.intermediateSteps[0], 'value'), false);
  const attempt = await request(`/exercises/${exerciseId}/attempts`, { token: alice.token, body: {
    response: { finalValue: 'true', intermediateValues: [{ operationPath: '/right', value: 'false' }] },
  } });
  const path = `/attempts/${attempt.body.attemptId}/explanation`;
  const feedback = await request(path, { token: alice.token, method: 'POST' });
  assert.equal(feedback.status, 200);
  assert.equal(feedback.body.status, 'reviewed');
  const audit = (await pool.query('SELECT * FROM feedback_request_logs WHERE attempt_id=$1', [attempt.body.attemptId])).rows;
  assert.equal(audit.length, 1);
  assert.equal(audit[0].outcome, 'fallback');
  assert.equal(audit[0].violation_identifier, 'AND_FALSE_OPERAND_ACCEPTED');
  assert.equal(audit[0].explanation, feedback.body.explanation);
  assert.ok(audit[0].completed_at);
  assert.equal((await request(path, { token: bob.token, method: 'POST' })).status, 404);
  assert.equal((await request(`/exercises/${randomUUID()}`, { token: alice.token })).status, 404);
});

test('progress read layer returns five owner-scoped rows and saved mastery snapshots', async () => {
  const aliceProgress = await request('/progress', { token: alice.token });
  const bobProgress = await request('/progress', { token: bob.token });
  assert.equal(aliceProgress.status, 200);
  assert.equal(aliceProgress.body.connectives.length, 5);
  const a = aliceProgress.body.connectives.find(r => r.connectiveType === 'disjunction');
  const b = bobProgress.body.connectives.find(r => r.connectiveType === 'disjunction');
  assert.equal(a.mastery.scoredCount, 5);
  assert.equal(a.mastery.accuracy, 0.6);
  assert.equal(b.mastery.scoredCount, 1);
  const untouched = aliceProgress.body.connectives.find(r => r.connectiveType === 'biconditional');
  assert.equal(untouched.hasAttempts, false);
  assert.equal(untouched.currentDifficulty, null);
  assert.equal(untouched.mastery.accuracy, null);
  assert.equal((await request('/progress')).status, 401);
});

test('remediation profiles use owner/target history without changing pathway or mastery', async () => {
  // Credential-less student and signed token: no registration/login quota is consumed.
  const carol = randomUUID();
  await pool.query('INSERT INTO students (id) VALUES ($1)', [carol]);
  await submitPretestFor(pool, carol);
  const token = jwt.sign({}, secret, { subject: carol, issuer: 'logic-remediation', audience: 'logic-students', expiresIn: '15m' });
  const [allFalse, oneTrue] = [randomUUID(), randomUUID()];
  for (const [id, assignment, correct] of [[allFalse, { p: false, q: false }, false], [oneTrue, { p: true, q: false }, true]]) {
    await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective)
      VALUES ($1,'profile-v1','p | q',$2,$3,'disjunction')`, [id, JSON.stringify(assignment), correct]);
  }
  const submit = async (id, finalValue, bearer = token) => {
    const response = await request(`/exercises/${id}/attempts`, { token: bearer, body: { response: { finalValue, intermediateValues: [] } } });
    assert.equal(response.status, 201);
    return response.body;
  };
  const first = await submit(allFalse, 'true');
  assert.equal(first.remediation.profile.type, 'introductory');
  assert.deepEqual(first.remediation.profile.evidence.occurrences, { OR_ALL_FALSE_ACCEPTED: 1 });
  assert.equal((await submit(oneTrue, 'false')).remediation.profile.type, 'introductory');
  const third = await submit(allFalse, 'true');
  assert.equal(third.remediation.action, 'drop-difficulty');
  assert.equal(third.currentDifficulty, 1);
  assert.equal(third.remediation.profile.type, 'introductory');
  const fourth = await submit(allFalse, 'true');
  assert.equal(fourth.remediation.action, 'assign-practice');
  assert.deepEqual(fourth.remediation.practiceCount, { min: 2, max: 3 });
  assert.equal(fourth.remediation.profile.type, 'persistent-misconception');
  assert.deepEqual(fourth.remediation.profile.evidence.repeatedViolations, ['OR_ALL_FALSE_ACCEPTED']);
  // Mastery remains four correct among the latest five scored attempts.
  const correct = [];
  for (let i = 0; i < 4; i++) correct.push(await submit(oneTrue, 'true'));
  assert.ok(correct.every(r => r.remediation.profile === null));
  assert.deepEqual(correct.map(r => r.mastery.mastered), [false, false, false, true]);
  assert.equal(correct[3].mastery.accuracy, 0.8);
  const lapse = await submit(allFalse, 'true');
  assert.equal(lapse.remediation.profile.type, 'targeted-refresher');
  assert.deepEqual(lapse.remediation.profile.evidence, { windowSize: 5, occurrences: { OR_ALL_FALSE_ACCEPTED: 1 }, previouslyMastered: true });
  assert.equal(lapse.mastery.mastered, true);
  const snapshot = await request(`/attempts/${fourth.attemptId}/diagnostics`, { token });
  assert.deepEqual(snapshot.body.remediation.profile, fourth.remediation.profile);
  // Another student's history never contributes to this profile.
  assert.equal((await submit(allFalse, 'true', bob.token)).remediation.profile.type, 'introductory');
});

test('Level 1 attempts are retained for remediation but excluded from mastery evidence', async () => {
  const dave = randomUUID();
  await pool.query('INSERT INTO students (id) VALUES ($1)', [dave]);
  await submitPretestFor(pool, dave);
  const token = jwt.sign({}, secret, { subject: dave, issuer: 'logic-remediation', audience: 'logic-students', expiresIn: '15m' });
  const [level1, allFalse, oneTrue] = [randomUUID(), randomUUID(), randomUUID()];
  for (const [id, formula, assignment, correct] of [[level1, 'p | p', { p: false }, false],
    [allFalse, 'p | q', { p: false, q: false }, false], [oneTrue, 'p | q', { p: true, q: false }, true]]) {
    await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective)
      VALUES ($1,'mastery-v2',$2,$3,$4,'disjunction')`, [id, formula, JSON.stringify(assignment), correct]);
  }
  const submit = async (id, finalValue) => {
    const response = await request(`/exercises/${id}/attempts`, { token, body: { response: { finalValue, intermediateValues: [] } } });
    assert.equal(response.status, 201);
    return response.body;
  };
  await submit(allFalse, 'true');
  await submit(allFalse, 'true');
  // A Level 1 failure still counts toward remediation: third shared violation, third consecutive failure.
  const recovery = await submit(level1, 'true');
  assert.equal(recovery.difficultyLevel, 1);
  assert.equal(recovery.remediation.action, 'drop-difficulty');
  assert.equal(recovery.currentDifficulty, 1);
  assert.equal(recovery.remediation.profile.type, 'persistent-misconception');
  assert.equal(recovery.mastery.scoredCount, 2);
  // Five correct Level 1 answers would have been a full mastered window under the previous rule.
  let latest;
  for (let i = 0; i < 5; i++) latest = await submit(level1, 'false');
  assert.deepEqual([latest.mastery.mastered, latest.mastery.sufficientEvidence, latest.mastery.scoredCount], [false, false, 2]);
  assert.equal(latest.mastery.version, 'mastery-v2');
  const eligible = [];
  for (let i = 0; i < 4; i++) eligible.push((await submit(oneTrue, 'true')).mastery);
  assert.deepEqual(eligible.map(m => m.scoredCount), [3, 4, 5, 5]);
  assert.deepEqual(eligible.map(m => m.sufficientEvidence), [false, false, true, true]);
  assert.deepEqual(eligible.map(m => m.accuracy), [1 / 3, 0.5, 0.6, 0.8]);
  assert.deepEqual(eligible.map(m => m.mastered), [false, false, false, true]);
  const levels = await pool.query(`SELECT difficulty_level, count(*)::int AS n FROM attempts WHERE student_id=$1
    GROUP BY difficulty_level ORDER BY difficulty_level`, [dave]);
  assert.deepEqual(levels.rows, [{ difficulty_level: 1, n: 6 }, { difficulty_level: 2, n: 6 }]);
  const state = await pool.query(`SELECT mastery_status FROM student_connective_progress WHERE student_id=$1 AND connective_type='disjunction'`, [dave]);
  assert.equal(state.rows[0].mastery_status, 'mastered');
});
