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
import { storeTemplateExercises } from '../../src/persistence/store-template-exercises.js';

const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));

test('v3 publication: dry run writes nothing; write serves 15-item sets, retires v2, keeps v2 sessions and reservations', async () => {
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
    // Practice templates for every connective, as on thesis_dev: none may become newly excluded.
    for (const connectiveType of ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']) {
      for (const difficulty of [1, 2, 3]) await storeTemplateExercises(pool, { connectiveType, difficulty, dryRun: false }).catch(() => {});
    }
    const [early, late] = [randomUUID(), randomUUID()];
    await pool.query('INSERT INTO students (id) VALUES ($1), ($2)', [early, late]);
    const repos = createRepositories(pool);
    const earlySession = await repos.testRepository.start('pretest-v2', early);

    const count = async t => Number((await pool.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
    const before = { exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') };
    const plan = await publishTestSetsV3(pool);
    assert.equal(plan.mode, 'dry-run');
    assert.equal(plan.pretest.length, 15); assert.equal(plan.posttest.length, 15);
    assert.equal(plan.newExercises, 10); assert.equal(plan.reservations, 10);
    assert.deepEqual(plan.pretest.slice(0, 10), v1.pretest);
    assert.deepEqual(plan.posttest.slice(0, 10), v1.posttest);
    assert.deepEqual(plan.pretest.slice(10).map(i => i.formula), ['¬(p↔q)', '¬(p∧q)∧p', '¬p∨¬q', '¬q→¬p', '¬p↔¬q']);
    assert.deepEqual(plan.posttest.slice(10).map(i => i.formula), ['¬p↔¬q', '¬p∨¬q', '¬(p↔q)', '¬q→¬p', '¬(p∧q)∧p']);
    assert.deepEqual(plan.retires, ['pretest-v2', 'posttest-v2']);
    assert.ok(plan.practiceChecked > 0);
    assert.deepEqual(plan.newlyExcluded, [], 'no active practice item becomes newly excluded');
    assert.deepEqual({ exercises: await count('exercises'), reserved: await count('reserved_test_items'), sets: await count('test_sets') }, before);

    await assert.rejects(publishTestSetsV3(pool, { write: true }), /already have sessions/);
    const reservedBefore = (await pool.query('SELECT formula_key, variable_assignment FROM reserved_test_items')).rows;
    await publishTestSetsV3(pool, { write: true, allowV2Sessions: true });
    assert.equal(await count('exercises'), before.exercises + 10);
    assert.equal(await count('reserved_test_items'), before.reserved + 10);
    const reservedAfter = (await pool.query('SELECT formula_key, variable_assignment FROM reserved_test_items')).rows.map(r => JSON.stringify(r));
    for (const r of reservedBefore) assert.ok(reservedAfter.includes(JSON.stringify(r)), 'v1 and v2 reservations are kept');
    await assert.rejects(publishTestSetsV3(pool, { write: true, allowV2Sessions: true }), /already exists/);

    let student = late;
    server = createApp({ ...repos, authenticate: (req, _res, next) => { req.auth = { studentId: student }; next(); }, feedbackProvider: {} }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const call = async (path, body) => {
      const r = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, body: await r.json() };
    };
    const listed = (await call('/tests/sets')).body;
    assert.deepEqual(listed.testSets.map(s => [s.id, Number(s.count)]), [['pretest-v3', 15]]);
    assert.equal((await call('/tests/sessions', { testSetId: 'pretest-v2' })).status, 404, 'a retired set cannot be newly started');
    const started = await call('/tests/sessions', { testSetId: 'pretest-v3' });
    assert.equal(started.status, 200);
    assert.equal(started.body.exercises.length, 15);
    student = early;   // a session already on v2 still resumes
    const resumed = await call('/tests/sessions', { testSetId: 'pretest-v2' });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.body.sessionId, earlySession.id);
    assert.equal(resumed.body.exercises.length, 25);
  } finally { if (server) await new Promise(r => server.close(r)); await db.close(); }
});
