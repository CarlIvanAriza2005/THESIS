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
import { storeTemplateExercises } from '../../src/persistence/store-template-exercises.js';
import { testFormV5 } from '../../src/config/test-items-v5.js';

// pretest-v5 / posttest-v5 (author decision changed on 2026-11-25: 15 items), published after v4 the way earlier versions were.
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));

test('v5 publication: dry run writes nothing; write serves 15-item sets, retires v4, keeps v4 sessions, never edits v4; locks hold', async () => {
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
    for (const connectiveType of ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']) {
      for (const difficulty of [1, 2, 3]) await storeTemplateExercises(pool, { connectiveType, difficulty, dryRun: false }).catch(() => {});
    }
    const [early, late] = [randomUUID(), randomUUID()];
    await pool.query('INSERT INTO students (id) VALUES ($1), ($2)', [early, late]);
    const repos = createRepositories(pool);
    const earlySession = await repos.testRepository.start('pretest-v4', early);
    const v4Before = (await pool.query("SELECT id, items FROM test_sets WHERE id IN ('pretest-v4','posttest-v4') ORDER BY id")).rows;

    const count = async t => Number((await pool.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
    const before = { exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') };
    const plan = await publishTestSetsV5(pool);
    assert.equal(plan.mode, 'dry-run');
    assert.deepEqual([plan.pretest.length, plan.posttest.length], [15, 15]);
    assert.deepEqual(plan.trueCount, { pretest: 8, posttest: 8 });
    assert.equal(plan.newExercises, 0, 'the Level 3 exercise rows from v2 are reused');
    assert.equal(plan.newReservations, 0, 'already reserved since v2');
    assert.deepEqual(plan.pretest.slice(0, 10), v1.pretest, 'positions 1-10: the v1 items unchanged');
    assert.deepEqual(plan.posttest.slice(0, 10), v1.posttest);
    assert.deepEqual(plan.pretest.slice(10).map(i => [i.formula, i.variableAssignment, i.version]),
      testFormV5('pretest', v1).slice(10).map(i => [i.formula, i.variableAssignment, 'test-item-l3-v1']));
    assert.deepEqual(plan.posttest.slice(10).map(i => i.formula), ['(p→q)↔r', '(p↔q)∨r', '¬((p∧q)∨r)', '(p→q)→r', '(p↔q)∧r']);
    assert.ok(![...plan.pretest, ...plan.posttest].some(i => i.version === 'test-item-l2-v1'), 'the v3-only Level 2 items are dropped');
    for (const item of [...plan.pretest, ...plan.posttest]) assert.equal(Object.hasOwn(item, 'correctValue') || Object.hasOwn(item, 'answer'), false, 'no stored answers');
    assert.deepEqual(plan.retires, ['pretest-v4', 'posttest-v4'], 'v3 is already retired; v4 is retired now');
    assert.ok(plan.practiceChecked > 0);
    assert.deepEqual(plan.newlyExcluded, []);
    assert.deepEqual({ exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') }, before);

    await assert.rejects(publishTestSetsV5(pool, { write: true }), /already have sessions/);
    await publishTestSetsV5(pool, { write: true, allowV4Sessions: true });
    assert.deepEqual({ exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') },
      { ...before, sets: before.sets + 2 });
    await assert.rejects(publishTestSetsV5(pool, { write: true, allowV4Sessions: true }), /already exists/);
    const active = (await pool.query("SELECT id FROM test_sets WHERE retired_at IS NULL AND id <> 'fixture-pretest' ORDER BY id")).rows.map(r => r.id);
    assert.deepEqual(active, ['posttest-v5', 'pretest-v5']);
    const v4After = (await pool.query("SELECT id, items FROM test_sets WHERE id IN ('pretest-v4','posttest-v4') ORDER BY id")).rows;
    assert.deepEqual(v4After, v4Before, 'v4 is retired, never edited');

    let student = late;
    server = createApp({ ...repos, authenticate: (req, _res, next) => { req.auth = { studentId: student }; next(); }, feedbackProvider: {} }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const call = async (path, body) => {
      const r = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, body: await r.json() };
    };
    assert.deepEqual((await call('/tests/sets')).body.testSets.map(s => [s.id, Number(s.count)]), [['pretest-v5', 15]]);
    for (const id of ['pretest-v4', 'pretest-v3']) assert.equal((await call('/tests/sessions', { testSetId: id })).status, 404, `${id} cannot be newly started`);
    // Locks: no post-test and no practice before the pre-test is submitted.
    const lockedPost = await call('/tests/sessions', { testSetId: 'posttest-v5' });
    assert.deepEqual([lockedPost.status, lockedPost.body.error.code], [409, 'PRETEST_REQUIRED']);
    const lockedPractice = await call('/exercises');
    assert.deepEqual([lockedPractice.status, lockedPractice.body.error.code], [409, 'PRETEST_REQUIRED']);
    const started = await call('/tests/sessions', { testSetId: 'pretest-v5' });
    assert.equal(started.status, 200);
    assert.equal(started.body.exercises.length, 15);
    // Level 3 steps below the root (the export's steps column): RTE thresholds 5 s, 4 s, 4 s, 4 s, 4 s.
    assert.deepEqual(started.body.exercises.slice(10).map(e => e.intermediateSteps.length), [2, 1, 1, 1, 1]);
    const submitted = await call(`/tests/sessions/${started.body.sessionId}/submit`, { answers: started.body.exercises.map(e => ({ exerciseId: e.exerciseId,
      response: { finalValue: 'true', intermediateValues: e.intermediateSteps.map(s => ({ operationPath: s.operationPath, value: 'true' })) } })) });
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    const scored = (await call(`/tests/sessions/${started.body.sessionId}/results`)).body;
    assert.equal(scored.total, 15);
    assert.equal(scored.correct, 8, 'all-true answers score the 8 true items');
    assert.equal((await call('/exercises')).status, 200, 'practice opens after the v5 pre-test');
    const post = await call('/tests/sessions', { testSetId: 'posttest-v5' });
    assert.equal(post.status, 200);
    assert.equal(post.body.exercises.length, 15);
    student = early;   // a session already on v4 still resumes
    const resumed = await call('/tests/sessions', { testSetId: 'pretest-v4' });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.body.sessionId, earlySession.id);
    assert.equal(resumed.body.exercises.length, 20);
  } finally { if (server) await new Promise(r => server.close(r)); await db.close(); }
});
