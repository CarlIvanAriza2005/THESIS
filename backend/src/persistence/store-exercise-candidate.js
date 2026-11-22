import { randomUUID } from 'node:crypto';
import { validateExerciseCandidate, EXERCISE_VALIDATION_VERSION } from '../domain/logic/exercise-candidate-validator.js';
import { MANUAL_EXERCISE_FIXTURES } from '../config/manual-exercise-fixtures.js';
import { listReservedTestItems, loadReservations, matchesReservation } from './test-item-reservations.js';

// Catalog, fixture, and reserved test items in validator form, read under the caller's lock.
export async function existingExerciseItems(client) {
  const { rows } = await client.query('SELECT formula, variable_assignment AS "variableAssignment" FROM exercises');
  return [...rows, ...MANUAL_EXERCISE_FIXTURES.map(({ formula, assignment }) => ({ formula, variableAssignment: assignment })),
    ...await listReservedTestItems(client)];
}

export async function storeExerciseCandidate(pool, { candidate, connectiveType, difficulty, promptVersion, generationId = randomUUID(),
  storageAuthorization = 'author-requested-catalog-expansion' }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize the duplicate check against all concurrent catalog writers.
    await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE reserved_test_items IN SHARE MODE');
    const checked = validateExerciseCandidate(candidate, connectiveType, { difficulty,
      existingExercises: await existingExerciseItems(client) });
    if (checked.validationStatus !== 'passed') {
      await client.query('ROLLBACK');
      return { stored: false, ...checked };
    }
    if (matchesReservation(await loadReservations(client), checked.exercise)) {
      await client.query('ROLLBACK');
      return { stored: false, validationStatus: 'failed', exercise: null,
        evidence: { ...checked.evidence, reservedTestItem: true, reason: 'Candidate matches a reserved test item under the reservation identity rule.' } };
    }
    const exerciseId = randomUUID();
    await client.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level)
      VALUES ($1,'ai-rule-validated-v2',$2,$3,$4,$5,$6)`,
    [exerciseId, checked.exercise.formula, JSON.stringify(checked.exercise.variableAssignment), checked.exercise.correctValue, connectiveType, difficulty]);
    await client.query(`INSERT INTO ai_generation_logs
      (id,kind,exercise_id,prompt_version,payload,validation_status,validation_rule_version,validation_evidence)
      VALUES ($1,'exercise',$2,$3,$4,'passed',$5,$6)`,
    [generationId, exerciseId, promptVersion, JSON.stringify({ candidate, model: 'gpt-5-mini',
      reviewStatus: 'rule-validated', expertReviewed: false, storageAuthorization }),
    EXERCISE_VALIDATION_VERSION, JSON.stringify(checked.evidence)]);
    await client.query('COMMIT');
    return { stored: true, exerciseId, ...checked };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
