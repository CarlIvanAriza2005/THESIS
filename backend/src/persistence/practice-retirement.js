import { reservationKey } from '../domain/logic/reservation-identity.js';
import { testItemOverlap } from '../domain/logic/test-overlap.js';
import { RETIRED_PRACTICE_EXERCISES } from '../config/retired-practice-exercises.js';
import { createRepositories } from './repositories.js';
import { sourceTestItems, protectedTestItems } from './protected-test-items.js';

const keyOf = (formula, variableAssignment) => { try { return reservationKey(formula, variableAssignment); } catch { return null; } };

// Applies the retirement list to a database. Dry run by default (read only). With write,
// sets retired_at and retired_reason on matching active rows in one transaction; rows and
// attempts are never deleted. Matching is by version plus reservation identity.
export async function retirePracticeExercises(pool, { entries = RETIRED_PRACTICE_EXERCISES, write = false } = {}) {
  const client = await pool.connect();
  try {
    await client.query(write ? 'BEGIN' : 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    if (write) await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
    const rows = (await client.query(`SELECT e.id, e.version, e.formula, e.variable_assignment AS "variableAssignment",
        e.retired_at AS "retiredAt", (SELECT count(*)::int FROM attempts a WHERE a.exercise_id = e.id) AS attempts
      FROM exercises e WHERE e.version = ANY($1) ORDER BY e.id`, [[...new Set(entries.map(e => e.version))]])).rows;
    const report = entries.map(entry => {
      const key = keyOf(entry.formula, entry.variableAssignment);
      const matches = rows.filter(r => r.version === entry.version && keyOf(r.formula, r.variableAssignment) === key);
      return { entry, matches: matches.map(({ id, retiredAt, attempts }) => ({ id, alreadyRetired: Boolean(retiredAt), attempts })) };
    });
    let retired = 0;
    if (write) {
      for (const { entry, matches } of report) {
        for (const m of matches.filter(m => !m.alreadyRetired)) {
          await client.query('UPDATE exercises SET retired_at = clock_timestamp(), retired_reason = $2 WHERE id = $1 AND retired_at IS NULL',
            [m.id, `${entry.reason} (retired by the ${entry.decidedBy} on ${entry.retiredOn})`]);
          retired++;
        }
      }
      await client.query('COMMIT');
    } else await client.query('ROLLBACK');
    return { mode: write ? 'write' : 'dry-run', report, retired };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

// Decision C1 audit of a live catalog: every active practice exercise (any origin: what
// students can list) whose formula is identical or logically equivalent to a formal test
// item. Exact test items never reach the list (reserved), so any hit is a violation. The
// result names the colliding test position only, never its formula or answer.
export async function practiceC1Violations(pool, { sourceItems = sourceTestItems() } = {}) {
  const practice = await createRepositories(pool).exerciseCatalog.listValidated();
  const protectedItems = await protectedTestItems(pool, sourceItems);
  return practice.flatMap(exercise => {
    const overlap = testItemOverlap(exercise, protectedItems);
    return overlap ? [{ exerciseId: exercise.id, version: exercise.version, formula: exercise.formula,
      connective: exercise.targetConnective, level: exercise.difficultyLevel, kind: overlap.kind, relation: overlap.relation,
      setId: overlap.item.setId ?? null, position: overlap.item.position ?? null }] : [];
  });
}
