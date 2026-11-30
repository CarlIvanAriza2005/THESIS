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
import { publishTestSetsV3 } from '../../src/persistence/publish-test-sets-v3.js';
import { publishTestSetsV4 } from '../../src/persistence/publish-test-sets-v4.js';
import { publishTestSetsV5 } from '../../src/persistence/publish-test-sets-v5.js';
import { publishTestSetsV6 } from '../../src/persistence/publish-test-sets-v6.js';
import { storeTemplateExercises } from '../../src/persistence/store-template-exercises.js';

// pretest-v6 / posttest-v6 (author decision 2026-11-26: 20 items, the v4 forms again), published
// after v5. Earlier v5 results are never rescored: raw 15-item scores stay, shown converted to /20.
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
const allTrue = exercises => exercises.map(e => ({ exerciseId: e.exerciseId,
  response: { finalValue: 'true', intermediateValues: e.intermediateSteps.map(s => ({ operationPath: s.operationPath, value: 'true' })) } }));

test('v6 publication: dry run writes nothing; write serves the 20-item v4 forms, retires v5, keeps v5 results raw and shows them /20', async () => {
  const db = new PGlite();
  const pool = { async query(sql, args) { return args ? db.query(sql, args) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  let server;
  try {
    await migrate(pool);
    for (const item of [...v1.pretest, ...v1.posttest]) {
      const ast = parseFormula(item.formula);
      await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`, [item.exerciseId, item.version, item.formula,
        JSON.stringify(item.variableAssignment), evaluateFormula(ast, item.variableAssignment).correctValue, ast.type, classifyDifficulty(ast).level]);
      await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [JSON.stringify(ast), JSON.stringify(item.variableAssignment), 'v1 fixture']);
    }
    await pool.query("INSERT INTO test_sets (id, kind, items) VALUES ('pretest-v1','pretest',$1), ('posttest-v1','posttest',$2)",
      [JSON.stringify(v1.pretest), JSON.stringify(v1.posttest)]);
    await publishTestSetsV2(pool, { write: true });
    await publishTestSetsV3(pool, { write: true });
    await publishTestSetsV4(pool, { write: true });
    await publishTestSetsV5(pool, { write: true });
    for (const connectiveType of ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']) {
      for (const difficulty of [1, 2, 3]) await storeTemplateExercises(pool, { connectiveType, difficulty, dryRun: false }).catch(() => {});
    }
    const [early, late] = [randomUUID(), randomUUID()];
    await pool.query('INSERT INTO students (id) VALUES ($1), ($2)', [early, late]);
    const repos = createRepositories(pool);
    let student = early;
    server = createApp({ ...repos, authenticate: (req, _res, next) => { req.auth = { studentId: student }; next(); }, feedbackProvider: {} }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const call = async (path, body) => {
      const r = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, body: await r.json() };
    };
    // A student who took the 15-item v5 pre-test before the change (all answers "true": 8 of 15).
    const v5Pre = await call('/tests/sessions', { testSetId: 'pretest-v5' });
    assert.equal(v5Pre.body.exercises.length, 15);
    assert.equal((await call(`/tests/sessions/${v5Pre.body.sessionId}/submit`, { answers: allTrue(v5Pre.body.exercises) })).status, 200);
    const responsesBefore = (await pool.query('SELECT * FROM test_responses ORDER BY session_id, position')).rows;
    const v4Before = (await pool.query("SELECT id, items FROM test_sets WHERE id IN ('pretest-v4','posttest-v4') ORDER BY id")).rows;
    const v5Before = (await pool.query("SELECT id, items FROM test_sets WHERE id IN ('pretest-v5','posttest-v5') ORDER BY id")).rows;

    const count = async t => Number((await pool.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
    const before = { exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') };
    const plan = await publishTestSetsV6(pool);
    assert.equal(plan.mode, 'dry-run');
    assert.deepEqual([plan.pretest.length, plan.posttest.length], [20, 20]);
    assert.deepEqual(plan.trueCount, { pretest: 10, posttest: 10 });
    assert.equal(plan.newExercises, 0, 'every exercise row exists since v2/v3');
    assert.equal(plan.newReservations, 0, 'every item already reserved');
    const fields = items => items.map(i => [i.exerciseId, i.version, i.formula, i.variableAssignment]);
    for (const kind of ['pretest', 'posttest']) assert.deepEqual(fields(plan[kind]), fields(v4Before.find(s => s.id === `${kind}-v4`).items), `${kind}: the v4 form, same exercise rows`);
    assert.deepEqual(plan.retires, ['pretest-v5', 'posttest-v5']);
    assert.deepEqual(plan.retiredSessions.map(s => [s.test_set_id, s.submitted]), [['pretest-v5', 1]]);
    assert.deepEqual(plan.newlyExcluded, []);
    assert.deepEqual({ exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') }, before);

    await assert.rejects(publishTestSetsV6(pool, { write: true }), /already have sessions/);
    await publishTestSetsV6(pool, { write: true, allowRetiredSessions: true });
    assert.deepEqual({ exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') },
      { ...before, sets: before.sets + 2 });
    await assert.rejects(publishTestSetsV6(pool, { write: true, allowRetiredSessions: true }), /already exists/);
    const active = (await pool.query("SELECT id FROM test_sets WHERE retired_at IS NULL AND id <> 'fixture-pretest' ORDER BY id")).rows.map(r => r.id);
    assert.deepEqual(active, ['posttest-v6', 'pretest-v6']);
    assert.deepEqual((await pool.query("SELECT id, items FROM test_sets WHERE id IN ('pretest-v4','posttest-v4') ORDER BY id")).rows, v4Before, 'v4 never edited');
    assert.deepEqual((await pool.query("SELECT id, items FROM test_sets WHERE id IN ('pretest-v5','posttest-v5') ORDER BY id")).rows, v5Before, 'v5 never edited');
    assert.deepEqual((await pool.query('SELECT * FROM test_responses ORDER BY session_id, position')).rows, responsesBefore, 'earlier answers never touched');

    // The earlier v5 result: raw 8 / 15 kept, shown as 10.7 / 20.
    const old = (await call(`/tests/sessions/${v5Pre.body.sessionId}/results`)).body;
    assert.deepEqual([old.testSetId, old.correct, old.total, old.converted], ['pretest-v5', 8, 15, { correct: 10.7, total: 20 }]);
    // That student counts as having done the pre-test and goes on to the 20-item post-test; the v6
    // pre-test is not offered to them (one pre-test per student, author decision 2026-11-29).
    assert.deepEqual((await call('/tests/sets')).body.testSets.map(s => [s.id, Number(s.count)]), [['posttest-v6', 20]]);
    const post = await call('/tests/sessions', { testSetId: 'posttest-v6' });
    assert.equal(post.status, 200);
    assert.equal(post.body.exercises.length, 20);
    for (const id of ['pretest-v5', 'posttest-v5']) {
      student = late;
      assert.equal((await call('/tests/sessions', { testSetId: id })).status, 404, `${id} cannot be newly started`);
    }

    // A new student: 20-item pre-test, scored out of 20, nothing converted.
    student = late;
    const started = await call('/tests/sessions', { testSetId: 'pretest-v6' });
    assert.equal(started.status, 200);
    assert.equal(started.body.exercises.length, 20);
    assert.equal((await call(`/tests/sessions/${started.body.sessionId}/submit`, { answers: allTrue(started.body.exercises) })).status, 200);
    const scored = (await call(`/tests/sessions/${started.body.sessionId}/results`)).body;
    assert.deepEqual([scored.correct, scored.total, scored.converted], [10, 20, null], 'all-true answers score the 10 true items');
  } finally { if (server) await new Promise(r => server.close(r)); await db.close(); }
});
