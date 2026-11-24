import { test, before, after } from 'node:test';
import { submitPretestFor } from '../fixtures/pretest.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createApp } from '../../src/app.js';
import { storeTemplateExercises } from '../../src/persistence/store-template-exercises.js';
import { TEMPLATE_ANNOTATIONS } from '../../src/config/template-annotations.js';

let db, pool, repos, server, base;
const students = { alice: randomUUID(), bob: randomUUID() };
const ids = {};
async function call(path, { student = students.alice, body, method = body ? 'POST' : 'GET' } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, { method, headers: { 'Content-Type': 'application/json', 'x-student': student },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
const submit = (exerciseId, finalValue, student) =>
  call(`/exercises/${exerciseId}/attempts`, { student, body: { response: { finalValue, intermediateValues: [] } } });
// The note defaults to off; these tests exercise it explicitly enabled unless stated.
function startServer(options = {}) {
  return createApp({ ...repos, feedbackProvider: { async generateFeedbackExplanation() { throw new Error('offline'); } },
    authenticate: (req, _res, next) => { req.auth = { studentId: req.headers['x-student'] }; next(); }, aboutFormulaNote: true, ...options });
}

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  repos = createRepositories(pool);
  for (const id of Object.values(students)) await pool.query('INSERT INTO students (id) VALUES ($1)', [id]);
  await submitPretestFor(pool);   // practice opens after the pre-test
  await storeTemplateExercises(pool, { connectiveType: 'negation', difficulty: 2, dryRun: false });
  await storeTemplateExercises(pool, { connectiveType: 'conjunction', difficulty: 2, dryRun: false });
  const row = async (version, assignment) => (await pool.query(
    'SELECT id FROM exercises WHERE version=$1 AND variable_assignment=$2::jsonb', [version, JSON.stringify(assignment)])).rows[0].id;
  ids.annotated = await row('template-v1:neg-2c', { p: true, q: false });       // ¬(p∨q) = false
  ids.author = await row('template-v1:neg-2a', { p: true });                    // ¬¬p, author structure, not annotated
  ids.plain = randomUUID();
  await pool.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective)
    VALUES ($1,'v1','¬(p∨q)',$2,false,'negation')`, [ids.plain, JSON.stringify({ p: true, q: false })]);
  server = startServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (db) await db.close();
});

test('about-formula returns the concept note for an annotated template exercise after an attempt', async () => {
  const attempt = await submit(ids.annotated, 'true');
  assert.equal(attempt.status, 201);
  const about = await call(`/attempts/${attempt.body.attemptId}/about-formula`);
  assert.equal(about.status, 200);
  assert.equal(about.body.status, 'available');
  assert.deepEqual(Object.keys(about.body.about).sort(), ['annotationStatus', 'computerStudiesExample', 'concept', 'explanation', 'templateId']);
  assert.equal(about.body.about.templateId, 'neg-2c');
  assert.equal(about.body.about.annotationStatus, 'adviser-approved-2026-10-21');
  const text = JSON.stringify(about.body);
  for (const hidden of ['correctValue', 'variableAssignment', 'misconceivedAs', 'expectedViolations', 'truthCondition']) {
    assert.equal(text.includes(hidden), false, hidden);
  }
  // The pre-answer exercise view is unchanged: no note before the student answers.
  const view = await call(`/exercises/${ids.annotated}`);
  assert.equal(JSON.stringify(view.body).includes('concept'), false);
});

test('the note is off by default and when explicitly off: no annotation content, no reads', async () => {
  const attempt = await submit(ids.annotated, 'false');
  assert.equal(attempt.body.isCorrect, true);
  for (const options of [{ aboutFormulaNote: undefined }, { aboutFormulaNote: false }, { aboutFormulaNote: 'on' }]) {
    let reads = 0;
    const counting = { ...repos, exerciseReader: { async findById(id) { reads++; return repos.exerciseReader.findById(id); } } };
    const app = createApp({ ...counting, feedbackProvider: {}, ...options,
      authenticate: (req, _res, next) => { req.auth = { studentId: students.alice }; next(); } }).listen(0, '127.0.0.1');
    await once(app, 'listening');
    try {
      const res = await fetch(`http://127.0.0.1:${app.address().port}/api/v1/attempts/${attempt.body.attemptId}/about-formula`);
      assert.deepEqual(await res.json(), { status: 'disabled', about: null }, JSON.stringify(options));
      assert.equal(reads, 0);
    } finally { await new Promise(resolve => app.close(resolve)); }
  }
});

test('unscored submissions never unlock the note, even for an annotated exercise', async () => {
  // null and '' are stored as missing, other text as unparseable: both unscored.
  for (const finalValue of [null, '', '   ', 'maybe', 'TRUE!']) {
    const attempt = await submit(ids.annotated, finalValue);
    assert.equal(attempt.status, 201, JSON.stringify(finalValue));
    assert.equal(attempt.body.isCorrect, null);
    const about = await call(`/attempts/${attempt.body.attemptId}/about-formula`);
    assert.deepEqual(about, { status: 200, body: { attemptId: attempt.body.attemptId, status: 'requires-scored-attempt', about: null } });
    assert.equal(JSON.stringify(about.body).includes(TEMPLATE_ANNOTATIONS['neg-2c'].explanation), false);
  }
  // Malformed submissions are rejected outright, so no attempt exists to ask about.
  for (const response of [{ finalValue: true, intermediateValues: [] }, { finalValue: 'true' }, { finalValue: 'true', intermediateValues: [{ operationPath: '/nope', value: 'true' }] }]) {
    const res = await call(`/exercises/${ids.annotated}/attempts`, { body: { response } });
    assert.equal(res.status, 400, JSON.stringify(response));
  }
  // The same exercise answered and scored does reveal the note.
  const scored = await submit(ids.annotated, 'false');
  assert.equal(scored.body.isCorrect, true);
  assert.equal((await call(`/attempts/${scored.body.attemptId}/about-formula`)).body.status, 'available');
});

test('plain and author-template exercises get no note, with an unchanged attempt flow', async () => {
  for (const id of [ids.plain, ids.author]) {
    const attempt = await submit(id, 'false');
    assert.equal(attempt.status, 201);
    const about = await call(`/attempts/${attempt.body.attemptId}/about-formula`);
    assert.deepEqual(about, { status: 200, body: { attemptId: attempt.body.attemptId, status: 'not-applicable', about: null } });
  }
});

test('about-formula is owner-scoped and validates attempt IDs', async () => {
  const attempt = await submit(ids.annotated, 'false');
  assert.equal((await call(`/attempts/${attempt.body.attemptId}/about-formula`, { student: students.bob })).status, 404);
  assert.equal((await call(`/attempts/${randomUUID()}/about-formula`)).status, 404);
  assert.equal((await call('/attempts/not-a-uuid/about-formula')).status, 400);
});

test('about-formula is blocked while the student has an active test', async () => {
  const carol = randomUUID();
  await pool.query('INSERT INTO students (id) VALUES ($1)', [carol]);
  const attempt = await submit(ids.annotated, 'false', carol);
  await pool.query('INSERT INTO test_sets VALUES ($1,$2,$3,DEFAULT)', ['about-fixture', 'pretest',
    JSON.stringify([{ exerciseId: ids.plain, version: 'v1', formula: '¬(p∨q)', variableAssignment: { p: true, q: false } }])]);
  assert.equal((await call('/tests/sessions', { student: carol, body: { testSetId: 'about-fixture' } })).status, 200);
  const blocked = await call(`/attempts/${attempt.body.attemptId}/about-formula`, { student: carol });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'TEST_ACTIVE');
});

test('prompt v5 is used only when selected, for an annotated exercise, and is audited as sent', async () => {
  const sent = [];
  const provider = { providerName: 'capture', async generateFeedbackExplanation({ prompt }) {
    sent.push(prompt.version); return { explanation: 'A brief explanation.' }; } };
  const servers = {};
  try {
    for (const version of ['v4', 'v5']) {
      const app = startServer({ feedbackProvider: provider, feedbackPromptVersion: version }).listen(0, '127.0.0.1');
      await once(app, 'listening');
      servers[version] = app;
    }
    const explain = async (version, exerciseId) => {
      // Correct step (p∨q is true) with a wrong final answer pinpoints the root negation error.
      const attempt = await call(`/exercises/${exerciseId}/attempts`, { body: { response: { finalValue: 'true',
        intermediateValues: [{ operationPath: '/operand', value: 'true' }] } } });
      assert.equal(attempt.status, 201);
      const res = await fetch(`http://127.0.0.1:${servers[version].address().port}/api/v1/attempts/${attempt.body.attemptId}/explanation`,
        { method: 'POST', headers: { 'x-student': students.alice } });
      assert.equal(res.status, 200);
      assert.deepEqual(Object.keys(await res.json()).sort(), ['attemptId', 'exerciseId', 'explanation', 'status']);
      const audit = await pool.query('SELECT prompt_version FROM feedback_request_logs WHERE attempt_id=$1', [attempt.body.attemptId]);
      return audit.rows[0].prompt_version;
    };
    assert.equal(await explain('v5', ids.annotated), 'feedback-prompt-v5');
    assert.equal(await explain('v4', ids.annotated), 'feedback-prompt-v4');
    assert.equal(await explain('v5', ids.plain), 'feedback-prompt-v4');
    assert.deepEqual(sent, ['feedback-prompt-v5', 'feedback-prompt-v4', 'feedback-prompt-v4']);
  } finally {
    for (const app of Object.values(servers)) await new Promise(resolve => app.close(resolve));
  }
});

test('remediation targeting: off by default, targeted after a real repeated violation, reserved items excluded, owner-scoped', async () => {
  const dave = randomUUID(), erin = randomUUID();
  for (const id of [dave, erin]) await pool.query('INSERT INTO students (id) VALUES ($1)', [id]);
  await submitPretestFor(pool, dave, erin);
  const on = startServer({ remediationTargeting: true }).listen(0, '127.0.0.1');
  await once(on, 'listening');
  const onBase = `http://127.0.0.1:${on.address().port}/api/v1`;
  const answer = async (finalValue, student = dave, url = base + '/api/v1') => {
    const res = await fetch(`${url}/exercises/${ids.annotated}/attempts`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-student': student },
      body: JSON.stringify({ response: { finalValue, intermediateValues: [{ operationPath: '/operand', value: 'true' }] } }) });
    assert.equal(res.status, 201);
    return res.json();
  };
  const suggestions = async (attemptId, url, student = dave) => {
    const res = await fetch(`${url}/attempts/${attemptId}/practice-recommendations`, { headers: { 'x-student': student } });
    return { status: res.status, body: await res.json() };
  };
  try {
    // Wrong, wrong, right, wrong: three NEG_TRUE_NOT_INVERTED in the latest five, no difficulty drop.
    await answer('true'); await answer('true'); await answer('false');
    const last = await answer('true', dave, onBase);
    assert.equal(last.remediation.action, 'assign-practice');
    assert.equal(last.currentDifficulty, 2);
    assert.equal(last.remediation.profile.type, 'persistent-misconception');
    // The flag never changes the submission response contract.
    assert.deepEqual(Object.keys(last.remediation).sort(), ['action', 'difficulty', 'generateExplanation', 'practiceCount', 'profile', 'targetConnective']);
    assert.deepEqual(last.remediation.practiceCount, { min: 2, max: 3 });

    assert.deepEqual((await suggestions(last.attemptId, base + '/api/v1')).body, { status: 'disabled', exercises: [] });
    const targeted = (await suggestions(last.attemptId, onBase)).body;
    assert.equal(targeted.status, 'targeted');
    // neg-2d overlaps a formal test item (decision C1) and was never populated; neg-2c and neg-2e interleave up to 3.
    assert.deepEqual(targeted.exercises.map(e => e.templateId), ['neg-2c', 'neg-2e', 'neg-2c']);
    assert.ok(targeted.exercises.every(e => e.exerciseId !== ids.annotated && e.difficultyLevel === 2 && e.targetConnective === 'negation'));

    // Reserving every neg-2e item for a test removes it from practice suggestions.
    const { rows } = await pool.query(`SELECT formula, variable_assignment FROM exercises WHERE version='template-v1:neg-2e'`);
    const { parseFormula } = await import('../../src/domain/logic/formula-parser.js');
    for (const row of rows) await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3)',
      [JSON.stringify(parseFormula(row.formula)), JSON.stringify(row.variable_assignment), 'targeting test']);
    const afterReserve = (await suggestions(last.attemptId, onBase)).body;
    assert.ok(afterReserve.exercises.length > 0);
    assert.ok(afterReserve.exercises.every(e => e.templateId === 'neg-2c'));

    // Another student can't read Dave's suggestions, and Erin's own first error has too little history.
    assert.equal((await suggestions(last.attemptId, onBase, erin)).status, 404);
    const erinAttempt = await answer('true', erin, onBase);
    assert.deepEqual((await suggestions(erinAttempt.attemptId, onBase, erin)).body.reason, 'insufficient-repeated-evidence');
  } finally { await new Promise(resolve => on.close(resolve)); }
});
