import { randomUUID } from 'node:crypto';
import { validateExerciseCandidate, EXERCISE_VALIDATION_VERSION } from '../domain/logic/exercise-candidate-validator.js';
import { MANUAL_EXERCISE_FIXTURES } from '../config/manual-exercise-fixtures.js';
import { listReservedTestItems, loadReservations, matchesReservation } from './test-item-reservations.js';
import { protectedTestItems } from './protected-test-items.js';
import { testItemOverlap } from '../domain/logic/test-overlap.js';

// Catalog, fixture, and reserved test items in validator form, read under the caller's lock.
export async function existingExerciseItems(client) {
  const { rows } = await client.query('SELECT formula, variable_assignment AS "variableAssignment" FROM exercises');
  return [...rows, ...MANUAL_EXERCISE_FIXTURES.map(({ formula, assignment }) => ({ formula, variableAssignment: assignment })),
    ...await listReservedTestItems(client)];
}

// testItems: when given (sourceTestItems() from protected-test-items.js), also apply
// adviser decision C1, the standard templates meet: reject any candidate whose formula is
// identical or logically equivalent to a formal test item, with any truth values and any
// variable names. The protected set is these items plus the reserved_test_items rows and
// test_sets items, read under this transaction's locks. Evidence names the colliding
// test position only, never its formula or answer.
export async function storeExerciseCandidate(pool, { candidate, connectiveType, difficulty, promptVersion, generationId = randomUUID(),
  storageAuthorization = 'author-requested-catalog-expansion', testItems = null }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize the duplicate check against all concurrent catalog writers.
    await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE reserved_test_items IN SHARE MODE');
    const checked = validateExerciseCandidate(candidate, connectiveType, { difficulty,
      existingExercises: await existingExerciseItems(client) });
    // C1 takes precedence over every other reason: any candidate whose formula parses is
    // checked, even one already failing on connective, level, answer or catalog duplicate,
    // so a test item is always classified (and redacted in batch output) as one.
    if (testItems && checked.evidence.formulaParsed === true) {
      const overlap = testItemOverlap(candidate, await protectedTestItems(client, testItems));
      if (overlap) {
        await client.query('ROLLBACK');
        const exact = overlap.kind === 'exact-test-item';
        return { stored: false, validationStatus: 'failed', exercise: null, evidence: { ...checked.evidence,
          code: overlap.kind, testOverlap: { kind: overlap.kind, relation: overlap.relation, setId: overlap.item.setId ?? null,
            position: overlap.item.position ?? null, source: overlap.item.source ?? null },
          reason: exact ? 'Candidate is a formal test item (decision C1).'
            : `Candidate formula is ${overlap.relation === 'identical' ? 'identical' : 'logically equivalent'} to a formal test item formula (decision C1).` } };
      }
    }
    if (checked.validationStatus !== 'passed') {
      await client.query('ROLLBACK');
      return { stored: false, ...checked };
    }
    if (matchesReservation(await loadReservations(client), checked.exercise)) {
      await client.query('ROLLBACK');
      return { stored: false, validationStatus: 'failed', exercise: null,
        evidence: { ...checked.evidence, code: 'exact-test-item', reservedTestItem: true, reason: 'Candidate matches a reserved test item under the reservation identity rule.' } };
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
