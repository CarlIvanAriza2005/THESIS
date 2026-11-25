import { MANUAL_EXERCISE_FIXTURES } from '../config/manual-exercise-fixtures.js';
import { listReservedTestItems } from './test-item-reservations.js';

// Catalog, fixture, and reserved test items in validator form, read under the caller's lock.
// Used by template storage (store-template-exercises.js) for its duplicate checks. (It lived in
// store-exercise-candidate.js, the AI exercise storage removed on 2026-11-25.)
export async function existingExerciseItems(client) {
  const { rows } = await client.query('SELECT formula, variable_assignment AS "variableAssignment" FROM exercises');
  return [...rows, ...MANUAL_EXERCISE_FIXTURES.map(({ formula, assignment }) => ({ formula, variableAssignment: assignment })),
    ...await listReservedTestItems(client)];
}
