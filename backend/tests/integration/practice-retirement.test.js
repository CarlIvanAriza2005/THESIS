import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { retirePracticeExercises, practiceC1Violations } from '../../src/persistence/practice-retirement.js';

let db, pool, repos;
const violating = randomUUID(), clean = randomUUID(), student = randomUUID(), attempt = randomUUID(), aiOne = randomUUID(), aiTwo = randomUUID();
const exercise = (id, version, formula, assignment, correct, connective) => pool.query(`INSERT INTO exercises
  (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level) VALUES ($1,$2,$3,$4,$5,$6,2)`,
  [id, version, formula, JSON.stringify(assignment), correct, connective]);

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  repos = createRepositories(pool);
  // The retired author item (p→q, p=T, q=T) and an unrelated practice item.
  await exercise(violating, 'author-reviewed-28-v1', 'p→q', { p: true, q: true }, true, 'implication');
  await exercise(clean, 'author-reviewed-28-v1', '¬¬p', { p: true }, true, 'negation');
  // Two AI-generated exercises: the whole version is retired (author decision 2026-11-25).
  await exercise(aiOne, 'ai-rule-validated-v2', '¬p', { p: false }, true, 'negation');
  await exercise(aiTwo, 'ai-rule-validated-v1', '¬(p∨q)', { p: false, q: false }, true, 'negation');
  // History on the violating item must survive retirement.
  await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [student, 'h@example.test', '$2a$12$' + 'x'.repeat(53)]);
  await pool.query(`INSERT INTO attempts (id, student_id, exercise_id, submitted_response, response_status, correct_value, is_correct, rule_version)
    VALUES ($1, $2, $3, '{}', 'evaluated', true, true, 'rules-v1')`, [attempt, student, violating]);
});
after(async () => { if (db) await db.close(); });

test('the C1 audit flags the active practice item that shares a test formula, naming the test position only', async () => {
  const violations = await practiceC1Violations(pool);
  assert.deepEqual(violations.map(v => [v.exerciseId, v.relation, v.setId, v.position]), [[violating, 'identical', 'pretest-v2', 4]]);
});

test('dry run changes nothing; write retires once with the reason, and is idempotent', async () => {
  const dry = await retirePracticeExercises(pool);
  assert.deepEqual(dry.report[0].matches, [{ id: violating, alreadyRetired: false, attempts: 1 }]);
  assert.equal(dry.retired, 0);
  assert.equal((await pool.query('SELECT retired_at FROM exercises WHERE id = $1', [violating])).rows[0].retired_at, null);

  assert.deepEqual(dry.versionReport[0].matches.map(m => [m.id, m.alreadyRetired]).sort(), [[aiOne, false], [aiTwo, false]].sort());
  assert.equal((await retirePracticeExercises(pool, { write: true })).retired, 3);
  const again = await retirePracticeExercises(pool, { write: true });
  assert.equal(again.retired, 0);
  assert.equal(again.report[0].matches[0].alreadyRetired, true);
  const row = (await pool.query('SELECT retired_at, retired_reason FROM exercises WHERE id = $1', [violating])).rows[0];
  assert.ok(row.retired_at);
  assert.match(row.retired_reason, /decision C1.*retired by the author on 2026-11-24/);
  const ai = (await pool.query('SELECT retired_reason FROM exercises WHERE id = ANY($1)', [[aiOne, aiTwo]])).rows.map(r => r.retired_reason);
  assert.deepEqual(ai, ['ai-exercises-removed-2026-11-25', 'ai-exercises-removed-2026-11-25'], 'the reason code exactly');
});

test('a retired item leaves practice everywhere but keeps its row and attempt history', async () => {
  assert.deepEqual((await repos.exerciseCatalog.listValidated()).map(e => e.id), [clean]);
  assert.equal(await repos.exerciseReader.findById(violating), null);
  assert.equal((await repos.exerciseReader.findById(clean)).id, clean);
  assert.equal('retiredAt' in await repos.exerciseReader.findById(clean), false);
  await assert.rejects(repos.attempts.save({ studentId: student, response: {}, diagnostic: { exerciseId: violating },
    targetConnective: 'implication', difficultyLevel: 2, updateProgress: true }), error => error.code === 'EXERCISE_NOT_FOUND');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercises WHERE id = $1', [violating])).rows[0].n, 1);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM attempts WHERE exercise_id = $1', [violating])).rows[0].n, 1);
  assert.deepEqual(await practiceC1Violations(pool), []);
});

test('a retirement must carry a reason', async () => {
  await assert.rejects(pool.query('UPDATE exercises SET retired_at = now() WHERE id = $1', [clean]), /exercises_retirement_explained/);
  await assert.rejects(pool.query("UPDATE exercises SET retired_at = now(), retired_reason = '' WHERE id = $1", [clean]), /exercises_retirement_explained/);
});
