import { createPool } from '../src/persistence/pool.js';
import { parseFormula } from '../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../src/domain/logic/truth-evaluator.js';

// Manual pipeline fixtures only, not reviewed question-bank content.
import { MANUAL_EXERCISE_FIXTURES as fixtures } from '../src/config/manual-exercise-fixtures.js';
const pool = createPool();
let client;
try {
  client = await pool.connect();
  const { rows: databases } = await client.query('SELECT current_database() AS name');
  if (databases[0].name !== 'thesis_dev') throw new Error('Test seeding is restricted to thesis_dev.');
  await client.query('BEGIN');
  for (const fixture of fixtures) {
    const correctValue = evaluateFormula(parseFormula(fixture.formula), fixture.assignment).correctValue;
    await client.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
    [fixture.id, 'manual-test-v1', fixture.formula, JSON.stringify(fixture.assignment), correctValue]);
    const { rows } = await client.query('SELECT formula, variable_assignment, correct_value FROM exercises WHERE id = $1', [fixture.id]);
    const existing = rows[0];
    if (existing.formula !== fixture.formula || existing.correct_value !== correctValue ||
        Object.keys(existing.variable_assignment).length !== Object.keys(fixture.assignment).length ||
        Object.entries(fixture.assignment).some(([key, value]) => existing.variable_assignment[key] !== value)) {
      throw new Error(`Existing exercise ${fixture.id} differs; no records overwritten.`);
    }
  }
  await client.query('COMMIT');
  const { rows } = await client.query(`SELECT id, version, formula, variable_assignment, correct_value
    FROM exercises WHERE id = ANY($1::uuid[]) ORDER BY id`, [fixtures.map(fixture => fixture.id)]);
  console.log(JSON.stringify({ database: 'thesis_dev', exercises: rows }, null, 2));
} catch (error) {
  if (client) await client.query('ROLLBACK');
  console.error(error.code ? `Seeding failed (${error.code}).` : error.message);
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
