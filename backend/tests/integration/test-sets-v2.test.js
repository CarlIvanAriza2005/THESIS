import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createApp } from '../../src/app.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { publishTestSetsV2 } from '../../src/persistence/publish-test-sets-v2.js';

const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));

test('v2 publication: dry run writes nothing, v1 retired, 25-item sets served, new items reserved from practice', async () => {
  const db = new PGlite();
  const pool = { async query(sql, args) { return args ? db.query(sql, args) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  let server;
  try {
    await migrate(pool);
    // Seed the published v1 sets exactly as recorded, with their reservations.
    for (const item of [...v1.pretest, ...v1.posttest]) {
      const ast = parseFormula(item.formula);
      await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`, [item.exerciseId, item.version, item.formula,
        JSON.stringify(item.variableAssignment), evaluateFormula(ast, item.variableAssignment).correctValue, ast.type, classifyDifficulty(ast).level]);
      await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
        [JSON.stringify(ast), JSON.stringify(item.variableAssignment), 'v1 fixture']);
    }
    await pool.query("INSERT INTO test_sets (id, kind, items) VALUES ('pretest-v1','pretest',$1), ('posttest-v1','posttest',$2)",
      [JSON.stringify(v1.pretest), JSON.stringify(v1.posttest)]);
    const [early, late] = [randomUUID(), randomUUID()];
    await pool.query('INSERT INTO students (id) VALUES ($1), ($2)', [early, late]);
    const repos = createRepositories(pool);
    const earlySession = await repos.testRepository.start('pretest-v1', early);

    const count = async t => Number((await pool.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
    const before = { exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') };
    const plan = await publishTestSetsV2(pool);
    assert.equal(plan.mode, 'dry-run');
    assert.equal(plan.pretest.length, 25); assert.equal(plan.posttest.length, 25); assert.equal(plan.newExercises, 30);
    assert.deepEqual(plan.pretest.slice(0, 10), v1.pretest);
    assert.deepEqual({ exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') }, before);

    await assert.rejects(publishTestSetsV2(pool, { write: true }), /already have sessions/);
    const written = await publishTestSetsV2(pool, { write: true, allowV1Sessions: true });
    assert.equal(written.mode, 'write');
    assert.equal(await count('exercises'), before.exercises + 30);
    assert.equal(await count('reserved_test_items'), before.reserved + 30);
    await assert.rejects(publishTestSetsV2(pool, { write: true, allowV1Sessions: true }), /already exists/);

    let student = late;
    server = createApp({ ...repos, authenticate: (req, res, next) => { req.auth = { studentId: student }; next(); }, feedbackProvider: {} })
      .listen(0, '127.0.0.1');
    await once(server, 'listening');
    const call = async (path, body) => {
      const r = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, body: await r.json() };
    };
    // Catalog shows only v2; a retired set can't be newly started.
    // Before the pre-test only the pre-test is listed, and the post-test can't be started.
    const listed = (await call("/tests/sets")).body;
    assert.deepEqual(listed.testSets.map(s => [s.id, Number(s.count)]), [['pretest-v2', 25]]);
    assert.equal(listed.posttestLocked, true);
    const blocked = await call('/tests/sessions', { testSetId: 'posttest-v2' });
    assert.equal(blocked.status, 409); assert.equal(blocked.body.error?.code ?? blocked.body.code, 'PRETEST_REQUIRED');
    assert.equal((await call('/tests/sessions', { testSetId: 'pretest-v1' })).status, 404);
    // Practice opens only after the pre-test.
    const locked = await call('/exercises');
    assert.equal(locked.status, 409); assert.equal(locked.body.error.code, 'PRETEST_REQUIRED');
    const started = await call('/tests/sessions', { testSetId: 'pretest-v2' });
    assert.equal(started.status, 200);
    assert.equal(started.body.exercises.length, 25);
    assert.ok(started.body.exercises.slice(10).every(e => e.intermediateSteps.length >= 1));
    // Submit the pre-test with correct answers; the post-test then appears and starts.
    const value = (formula, assignment) => { const ast = parseFormula(formula);
      return String(evaluateFormula(ast, Object.fromEntries(Object.entries(assignment).filter(([k]) => new RegExp(`\\b${k}\\b`).test(formula)))).correctValue); };
    const answers = started.body.exercises.map(e => ({ exerciseId: e.exerciseId, response: { finalValue: value(e.formula, e.variableAssignment),
      intermediateValues: e.intermediateSteps.map(step => ({ operationPath: step.operationPath, value: value(step.formula, e.variableAssignment) })) } }));
    const submitted = await call(`/tests/sessions/${started.body.sessionId}/submit`, { answers });
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    assert.deepEqual((await call(`/tests/sessions/${started.body.sessionId}/results`)).body.correct, 25);
    // Practice is now open, and none of the 30 new tasks reaches it.
    const newIds = new Set(written.pretest.slice(10).concat(written.posttest.slice(10)).map(i => i.exerciseId));
    assert.equal(newIds.size, 30);
    const practice = await call('/exercises');
    assert.equal(practice.status, 200);
    assert.ok(practice.body.exercises.every(e => !newIds.has(e.exerciseId)));
    const after = (await call('/tests/sets')).body;
    assert.deepEqual(after.testSets.map(s => s.id), ['posttest-v2', 'pretest-v2']);
    assert.equal(after.posttestLocked, false);
    assert.equal((await call('/tests/sessions', { testSetId: 'posttest-v2' })).status, 200);
    // A session already on a retired set still resumes.
    student = early;
    const resumed = await call('/tests/sessions', { testSetId: 'pretest-v1' });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.body.sessionId, earlySession.id);
    assert.equal(resumed.body.exercises.length, 10);
  } finally { if (server) await new Promise(r => server.close(r)); await db.close(); }
});
