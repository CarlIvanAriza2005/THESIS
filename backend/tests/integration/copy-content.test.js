import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { copyContent, CONTENT_TABLES } from '../../src/persistence/copy-content.js';

const open = [];
function database() {
  const db = new PGlite();
  open.push(db);
  const pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  return pool;
}
const count = async (pool, table, where = 'TRUE') => (await pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, [])).rows[0].n;

let source;
const exerciseId = randomUUID(), studentId = randomUUID(), attemptId = randomUUID();
before(async () => {
  source = database();
  await migrate(source);
  await source.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
    VALUES ($1, 'ai-rule-validated-v2', 'p∧q', '{"p":true,"q":false}', false, 'conjunction', 2)`, [exerciseId]);
  await source.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value) VALUES ($1, 'author-reviewed-28-v1', '¬p', '{"p":true}', false)`, [randomUUID()]);
  await source.query('INSERT INTO test_sets (id, kind, items) VALUES ($1, $2, $3)', ['pretest-v2', 'pretest', JSON.stringify([{ exerciseId }])]);
  await source.query('INSERT INTO reserved_test_items VALUES ($1, $2, $3)', ['{"type":"variable","name":"p"}', '{"p":true}', 'test item']);
  await source.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference) VALUES ('cta-v1', $1, 'r1', '{}', 'pending')`,
    [JSON.stringify([{ t: 1 }, { t: 2 }, { t: 3 }])]);
  // Exercise-generation log: travels. Feedback log tied to a student's attempt: stays behind.
  await source.query(`INSERT INTO ai_generation_logs (id, kind, exercise_id, prompt_version, payload, validation_status, validation_rule_version, validation_evidence)
    VALUES ($1, 'exercise', $2, 'exercise-prompt-v3', '{"note":"generated"}', 'passed', 'v3', '{}')`, [randomUUID(), exerciseId]);
  await source.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [studentId, 'student@example.test', '$2a$12$' + 'x'.repeat(53)]);
  await source.query(`INSERT INTO attempts (id, student_id, exercise_id, submitted_response, response_status, correct_value, is_correct, rule_version)
    VALUES ($1, $2, $3, '{}', 'evaluated', false, true, 'rules-v1')`, [attemptId, studentId, exerciseId]);
  await source.query(`INSERT INTO ai_generation_logs (id, kind, attempt_id, prompt_version, payload, validation_status)
    VALUES ($1, 'feedback', $2, 'feedback-prompt-v4', '{"student":"data"}', 'pending')`, [randomUUID(), attemptId]);
});
after(async () => { for (const db of open) await db.close(); });

test('dry run reports the plan and leaves an empty target untouched', async () => {
  const target = database();
  const r = await copyContent({ sourcePool: source, targetPool: target });
  assert.equal(r.mode, 'dry-run');
  assert.deepEqual(Object.fromEntries(r.plan.map(p => [p.table, p.rows])),
    { exercises: 2, test_sets: 1, reserved_test_items: 1, cta_instruments: 1, ai_generation_logs: 1 });
  assert.equal(r.pendingOnTarget.length, r.sourceMigrations);
  assert.equal((await target.query("SELECT to_regclass('schema_migrations') AS t", [])).rows[0].t, null);
});

test('write migrates the target and copies content only, exactly', async () => {
  const target = database();
  const r = await copyContent({ sourcePool: source, targetPool: target, write: true });
  assert.equal(r.mode, 'write');
  for (const { table, where } of CONTENT_TABLES) assert.equal(await count(target, table), await count(source, table, where), table);
  assert.equal(await count(target, 'ai_generation_logs', "kind = 'feedback'"), 0);
  for (const table of ['students', 'attempts', 'violation_records', 'test_sessions', 'research_acknowledgments']) assert.equal(await count(target, table), 0, table);
  const copied = (await target.query('SELECT created_at::text AS c, variable_assignment FROM exercises WHERE id = $1', [exerciseId])).rows[0];
  const original = (await source.query('SELECT created_at::text AS c, variable_assignment FROM exercises WHERE id = $1', [exerciseId])).rows[0];
  assert.deepEqual(copied, original);   // full timestamp precision and JSONB survive
  await assert.rejects(copyContent({ sourcePool: source, targetPool: target, write: true }), /Target already holds exercises \(2\)/);
});

test('a target with any student is refused, in dry run and write', async () => {
  const target = database();
  await migrate(target);
  await target.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [randomUUID(), 'live@example.test', '$2a$12$' + 'x'.repeat(53)]);
  await assert.rejects(copyContent({ sourcePool: source, targetPool: target }), /Target already holds students \(1\)/);
  await assert.rejects(copyContent({ sourcePool: source, targetPool: target, write: true }), /students \(1\)/);
  assert.equal(await count(target, 'exercises'), 0);
});

test('a mismatch after copying rolls the whole copy back', async () => {
  const target = database();
  await migrate(target);
  // Corrupt one table on the way in: the digest check must catch it and undo every table.
  await target.query(`CREATE FUNCTION tamper() RETURNS trigger AS $$ BEGIN NEW.reason := 'altered'; RETURN NEW; END $$ LANGUAGE plpgsql;
    CREATE TRIGGER tamper BEFORE INSERT ON reserved_test_items FOR EACH ROW EXECUTE FUNCTION tamper();`);
  await assert.rejects(copyContent({ sourcePool: source, targetPool: target, write: true }), /reserved_test_items: .*contents differ; rolled back/);
  for (const { table } of CONTENT_TABLES) assert.equal(await count(target, table), 0, table);
});

test('differing migration ledgers are refused; the same database is refused', async () => {
  const ahead = database();
  await migrate(ahead);
  await ahead.query("INSERT INTO schema_migrations (name, checksum) VALUES ('999_future.sql', 'x')", []);
  await assert.rejects(copyContent({ sourcePool: ahead, targetPool: database(), write: true }), /ledgers differ/);
  await assert.rejects(copyContent({ sourcePool: source, targetPool: source }), /same database/);
});
