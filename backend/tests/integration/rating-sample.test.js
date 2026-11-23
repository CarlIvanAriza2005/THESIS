import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { collectAIExercises, CONNECTIVES } from '../../src/analysis/rating-sample.js';

let db, pool;
const FORMULA = { negation: '¬(p∧(q∨r))', conjunction: 'p∧(q∨r)', disjunction: 'p∨(q∧r)', implication: 'p→(q∨r)', biconditional: 'p↔(q∨r)' };
const assignment = i => ({ p: !!(i & 4), q: !!(i & 2), r: !!(i & 1) });
const assignment2 = i => ({ p: !!(i & 2), q: !!(i & 1) });
async function exercise({ version, formula, variableAssignment, connective, level, logged }) {
  const id = randomUUID();
  await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
    VALUES ($1,$2,$3,$4,true,$5,$6)`, [id, version, formula, JSON.stringify(variableAssignment), connective, level]);
  if (logged) await pool.query(`INSERT INTO ai_generation_logs (id, kind, exercise_id, prompt_version, payload, validation_status,
    validation_rule_version, validation_evidence) VALUES ($1,'exercise',$2,'exercise-prompt-v3','{}','passed','v','{}')`, [randomUUID(), id]);
  return id;
}
const read = async (fn) => {
  const client = await pool.connect();
  await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try { return await fn(client); } finally { await client.query('ROLLBACK'); }
};

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  for (const connective of CONNECTIVES) {
    for (let i = 0; i < 6; i += 1) {
      await exercise({ version: 'ai-rule-validated-v2', formula: FORMULA[connective], variableAssignment: assignment(i), connective, level: 2 + (i % 2), logged: true });
    }
    await exercise({ version: 'author-reviewed-28-v1', formula: `${FORMULA[connective].replace('r', 's')}`, variableAssignment: { p: true, q: true, s: true }, connective, level: 2, logged: false });
  }
  // Excluded: a reserved test item, and an AI-version row without a passed generation log.
  await exercise({ version: 'ai-rule-validated-v2', formula: '¬p∨q', variableAssignment: assignment2(1), connective: 'negation', level: 2, logged: true });
  await pool.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3)', [JSON.stringify(parseFormula('¬p∨q')), JSON.stringify(assignment2(1)), 'test item']);
  await exercise({ version: 'ai-rule-validated-v2', formula: '¬(p∨q)', variableAssignment: assignment2(0), connective: 'negation', level: 2, logged: false });
});
after(async () => { if (db) await db.close(); });

test('samples six logged, non-reserved AI exercises per connective, spread over levels, with a non-AI comparison bank', async () => {
  const supply = await read(client => collectAIExercises(client, { seed: 'it' }));
  assert.deepEqual(supply.shortfall, []);
  assert.equal(supply.sample.length, 30);
  for (const connective of CONNECTIVES) {
    const mine = supply.sample.filter(e => e.connective === connective);
    assert.equal(mine.length, 6);
    assert.deepEqual(mine.map(e => e.level).sort(), [2, 2, 2, 3, 3, 3]);
    assert.equal(supply.available[connective], 6);
  }
  assert.ok(!supply.sample.some(e => e.formula === '¬p∨q' || e.formula === '¬(p∨q)'));
  assert.ok(supply.sample.every(e => e.version === 'ai-rule-validated-v2'));
  assert.deepEqual(supply.comparison['negation-2'], ['¬(p∧(q∨s))']);
  assert.equal(supply.bankSize, 5);
  assert.deepEqual((await read(client => collectAIExercises(client, { seed: 'it' }))).sample.map(e => e.id), supply.sample.map(e => e.id));
});

test('a connective with too few AI exercises is reported as a shortfall and not sampled', async () => {
  await pool.query(`DELETE FROM ai_generation_logs WHERE exercise_id IN (SELECT id FROM exercises WHERE target_connective = 'biconditional'
    AND version = 'ai-rule-validated-v2' AND variable_assignment = $1::jsonb)`, [JSON.stringify(assignment(0))]);
  const supply = await read(client => collectAIExercises(client, { seed: 'it' }));
  assert.deepEqual(supply.shortfall, ['biconditional: 5 of 6']);
  assert.equal(supply.sample.filter(e => e.connective === 'biconditional').length, 0);
});
