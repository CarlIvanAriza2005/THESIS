import { randomUUID } from 'node:crypto';
import { CONNECTIVES } from '../domain/logic/formula.js';
import { generateTemplateExercises } from '../domain/logic/template-exercise-generator.js';
import { existingExerciseItems } from './store-exercise-candidate.js';
import { loadReservations, matchesReservation } from './test-item-reservations.js';
import { EXERCISE_TEMPLATES, isPracticeTemplate, PRACTICE_EXCLUSION_REASON } from '../config/exercise-templates.js';

// Stores up to `limit` template exercises for one connective and level, checking
// duplicates against the catalog, fixtures, and reserved test items under the
// same locks as AI candidate storage. dryRun plans inside a READ ONLY snapshot:
// no locks, no inserts, and the database rejects any write. Template items are
// deterministic, so no ai_generation_logs row is written.
export async function storeTemplateExercises(pool, { connectiveType, difficulty, limit = Infinity, dryRun = true, createId = randomUUID }) {
  if (limit !== Infinity && (!Number.isInteger(limit) || limit < 1)) throw new TypeError('limit must be a positive integer.');
  const client = await pool.connect();
  try {
    if (dryRun) await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    else {
      await client.query('BEGIN');
      await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
      await client.query('LOCK TABLE reserved_test_items IN SHARE MODE');
    }
    // Adviser decision C1: templates overlapping formal test items never reach practice.
    const excludedTemplates = EXERCISE_TEMPLATES.filter(t => t.connectiveType === connectiveType && t.difficulty === difficulty &&
      !isPracticeTemplate(t.id)).map(t => ({ templateId: t.id, reason: PRACTICE_EXCLUSION_REASON }));
    const generated = generateTemplateExercises({ connectiveType, difficulty, existingExercises: await existingExerciseItems(client),
      templates: EXERCISE_TEMPLATES.filter(t => isPracticeTemplate(t.id)) });
    // Same reservation identity as read-time checks: renamed or operand-swapped copies of test items are skipped.
    const reservations = await loadReservations(client);
    const reserved = generated.exercises.filter(e => matchesReservation(reservations, e));
    const exercises = generated.exercises.filter(e => !reserved.includes(e));
    const result = { ...generated, exercises, excludedTemplates,
      skippedItems: [...generated.skippedItems, ...reserved.map(e => ({ templateId: e.templateId, variableAssignment: e.variableAssignment,
        reason: 'Matches a reserved test item under the reservation identity rule.' }))],
      ...(exercises.length ? {} : { status: 'unavailable', reason: !generated.templateCount && excludedTemplates.length
        ? `All templates for ${connectiveType} Level ${difficulty} are excluded from practice (adviser decision C1).`
        : generated.reason ?? `No new template exercises remain for ${connectiveType} Level ${difficulty}.` }) };
    const selected = result.exercises.slice(0, limit).map(exercise => ({ exerciseId: createId(), ...exercise }));
    for (const e of dryRun ? [] : selected) {
      await client.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [e.exerciseId, `${result.templateVersion}:${e.templateId}`, e.formula,
        JSON.stringify(e.variableAssignment), e.correctValue, e.targetConnective, e.difficultyLevel]);
    }
    await client.query(dryRun || !selected.length ? 'ROLLBACK' : 'COMMIT');
    return { ...result, stored: !dryRun && selected.length > 0, selected,
      selectedStructureCount: new Set(selected.map(e => e.structure)).size };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

// Every connective/level cell, one transaction per cell. A failure stops the run;
// cells already written stay committed, and a rerun skips them as duplicates.
export async function populateTemplateCatalog(pool, { limit = Infinity, write = false } = {}) {
  const cells = [];
  for (const connectiveType of CONNECTIVES) for (const difficulty of [1, 2, 3]) {
    const r = await storeTemplateExercises(pool, { connectiveType, difficulty, limit, dryRun: !write });
    cells.push({ connectiveType, difficulty, status: r.status, templates: r.templateCount, available: r.exercises.length,
      selected: r.selected.length, selectedStructures: r.selectedStructureCount, skippedDuplicates: r.skippedItems.length,
      rejectedTemplates: r.rejectedTemplates, excludedTemplates: r.excludedTemplates.map(e => e.templateId), stored: r.stored, ...(r.reason ? { reason: r.reason } : {}) });
  }
  return { mode: write ? 'write' : 'dry-run', perCell: limit === Infinity ? 'all' : limit,
    totalSelected: cells.reduce((sum, c) => sum + c.selected, 0), cells };
}
