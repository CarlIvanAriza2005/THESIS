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

const CX = 'IMP_COUNTEREXAMPLE_ACCEPTED';
let db, pool, repos, on, off, onBase, offBase;
const students = { dana: randomUUID(), eli: randomUUID(), fay: randomUUID() };
const rowFor = async (version, assignment) => (await pool.query(
  'SELECT id FROM exercises WHERE version=$1 AND variable_assignment=$2::jsonb', [version, JSON.stringify(assignment)])).rows[0].id;
async function call(url, path, student, body) {
  const res = await fetch(`${url}/api/v1${path}`, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'x-student': student }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
const answer = (exerciseId, student, finalValue, intermediateValues) =>
  call(onBase, `/exercises/${exerciseId}/attempts`, student, { response: { finalValue, intermediateValues } });
const server = async options => {
  const app = createApp({ ...repos, feedbackProvider: {}, ...options,
    authenticate: (req, _res, next) => { req.auth = { studentId: req.headers['x-student'] }; next(); } }).listen(0, '127.0.0.1');
  await once(app, 'listening');
  return app;
};

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  repos = createRepositories(pool);
  for (const id of Object.values(students)) await pool.query('INSERT INTO students (id) VALUES ($1)', [id]);
  await submitPretestFor(pool);   // practice opens after the pre-test
  await storeTemplateExercises(pool, { connectiveType: 'implication', difficulty: 2, dryRun: false });
  on = await server({ studyPlan: true });
  off = await server({});
  onBase = `http://127.0.0.1:${on.address().port}`;
  offBase = `http://127.0.0.1:${off.address().port}`;
});
after(async () => {
  for (const app of [on, off]) if (app) await new Promise(resolve => app.close(resolve));
  if (db) await db.close();
});

test('the study plan is off by default', async () => {
  assert.deepEqual((await call(offBase, '/study-plan', students.dana)).body, { status: 'disabled', episodes: [] });
});

test('a repeated misconception opens an episode with focused practice, and three correct answers resolve it', async () => {
  // (p→q)→p with p=F, q=T: the root is a counterexample.
  const cx = await rowFor('template-v1:imp-2e', { p: false, q: true });
  const wrong = () => answer(cx, students.dana, 'true', [{ operationPath: '/left', value: 'true' }]);
  await wrong(); await wrong();
  await answer(cx, students.dana, 'false', [{ operationPath: '/left', value: 'true' }]);   // avoids a difficulty drop
  const trigger = await wrong();
  assert.equal(trigger.body.remediation.profile.type, 'persistent-misconception');
  assert.equal(trigger.body.currentDifficulty, 2);

  const plan = (await call(onBase, '/study-plan', students.dana)).body;
  assert.equal(plan.status, 'available');
  assert.equal(plan.episodes.length, 1);
  const episode = plan.episodes[0];
  assert.deepEqual([episode.violationIdentifier, episode.status, episode.streak, episode.required], [CX, 'open', 0, 3]);
  assert.match(episode.reviewCard, /implication/);
  assert.equal(episode.focusedPractice.level, 2);
  assert.ok(episode.focusedPractice.exercises.length > 0);
  assert.ok(episode.focusedPractice.exercises.every(e => e.difficultyLevel === 2 && e.targetConnective === 'implication'));

  // Answer focused items correctly: p→¬p with p=T is a counterexample (T→F).
  const focused = await rowFor('template-v1:imp-2f', { p: true });
  for (let i = 0; i < 3; i++) {
    const res = await answer(focused, students.dana, 'false', [{ operationPath: '/right', value: 'false' }]);
    assert.equal(res.body.isCorrect, true);
  }
  const after = (await call(onBase, '/study-plan', students.dana)).body;
  assert.deepEqual(after.episodes.map(e => [e.violationIdentifier, e.status]), [[CX, 'resolved']]);
  assert.equal(Object.hasOwn(after.episodes[0], 'focusedPractice'), false);
});

test('each student sees only their own episodes', async () => {
  assert.deepEqual((await call(onBase, '/study-plan', students.eli)).body, { status: 'available', version: 'remediation-v2', episodes: [] });
});

test('focused practice never includes a reserved test item, even a renamed copy', async () => {
  const cx = await rowFor('template-v1:imp-2e', { p: false, q: false });   // (F→F)→F: also a counterexample
  for (const value of ['true', 'true', 'false', 'true']) {
    await answer(cx, students.fay, value, [{ operationPath: '/left', value: 'true' }]);
  }
  const focused = await rowFor('template-v1:imp-2f', { p: true });
  const before = (await call(onBase, '/study-plan', students.fay)).body.episodes[0].focusedPractice.exercises;
  assert.ok(before.some(e => e.exerciseId === focused));
  await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3)', [JSON.stringify(parseFormula('a→¬a')), JSON.stringify({ a: true }), 'test set']);
  const after = (await call(onBase, '/study-plan', students.fay)).body.episodes[0].focusedPractice.exercises;
  assert.equal(after.some(e => e.exerciseId === focused), false);
});

test('the study plan is blocked while a test is active', async () => {
  const id = await rowFor('template-v1:imp-2e', { p: true, q: true });
  await pool.query('INSERT INTO test_sets VALUES ($1,$2,$3,DEFAULT)', ['plan-fixture', 'posttest',
    JSON.stringify([{ exerciseId: id, version: 'template-v1:imp-2e', formula: '(p→q)→p', variableAssignment: { p: true, q: true } }])]);
  assert.equal((await call(onBase, '/tests/sessions', students.eli, { testSetId: 'plan-fixture' })).status, 200);
  const blocked = await call(onBase, '/study-plan', students.eli);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'TEST_ACTIVE');
});
