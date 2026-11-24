import { validateOrderedChoice, questionsInOrder } from '../domain/cta/ordered-choice.js';
import { REVIEW_STATUSES, AUTHOR_REVIEW_STATUS } from '../domain/cta/review-status.js';

// Publishes an ordered-choice CTA instrument version and retires every other active instrument,
// the way test sets are versioned: never overwritten, never edited, old submissions untouched.
// Dry run by default (READ ONLY transaction). The full content (with levelRationale, notes and
// reference, which students never see) is stored in cta_instruments.content.
export async function publishOrderedChoice(pool, raw, { write = false, reviewStatus = AUTHOR_REVIEW_STATUS, reviewReference } = {}) {
  validateOrderedChoice(raw);
  if (!REVIEW_STATUSES.includes(reviewStatus)) throw new Error(`Unknown review status ${reviewStatus}.`);
  if (typeof reviewReference !== 'string' || !reviewReference.trim()) throw new Error('A review reference is required.');
  const client = await pool.connect();
  try {
    await client.query(write ? 'BEGIN' : 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    if (write) await client.query('LOCK TABLE cta_instruments IN EXCLUSIVE MODE');
    if ((await client.query('SELECT 1 FROM cta_instruments WHERE id = $1', [raw.id])).rows.length) {
      throw new Error(`${raw.id} already exists; existing instruments are never overwritten.`);
    }
    const retires = (await client.query('SELECT id FROM cta_instruments WHERE retired_at IS NULL ORDER BY created_at, id')).rows.map(r => r.id);
    if (write) {
      const tasks = raw.tasks.map(t => ({ taskType: t.taskType, prompt: t.title }));
      const rationale = Object.fromEntries(questionsInOrder(raw).map(q => [q.id, q.levelRationale ?? null]));
      await client.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status, format, content, pilot_enabled)
        VALUES ($1, $2, $3, $4, $5, $6, 'ordered-choice', $7, false)`,
      [raw.id, JSON.stringify(tasks), raw.rubricVersion, JSON.stringify({ levelRationale: rationale }), reviewReference, reviewStatus, JSON.stringify(raw)]);
      if (retires.length) await client.query('UPDATE cta_instruments SET retired_at = clock_timestamp(), pilot_enabled = false WHERE id = ANY($1)', [retires]);
      await client.query('COMMIT');
    } else await client.query('ROLLBACK');
    return { mode: write ? 'write' : 'dry-run', id: raw.id, format: 'ordered-choice', reviewStatus, reviewReference,
      tasks: raw.tasks.length, questions: questionsInOrder(raw).length, options: questionsInOrder(raw).reduce((n, q) => n + q.options.length, 0), retires };
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

// Changes an instrument's review status (e.g. author-reviewed -> adviser-approved once the adviser
// has reviewed it). Attempts keep the status recorded when they started. Dry run by default.
export async function setCTAReviewStatus(pool, id, reviewStatus, reviewReference, { write = false } = {}) {
  if (!REVIEW_STATUSES.includes(reviewStatus)) throw new Error(`Unknown review status ${reviewStatus}.`);
  if (typeof reviewReference !== 'string' || !reviewReference.trim()) throw new Error('A review reference is required.');
  const row = (await pool.query('SELECT id, review_status AS "reviewStatus", review_reference AS "reviewReference" FROM cta_instruments WHERE id = $1', [id])).rows[0];
  if (!row) throw new Error(`Instrument ${id} not found.`);
  if (write) await pool.query('UPDATE cta_instruments SET review_status = $2, review_reference = $3 WHERE id = $1', [id, reviewStatus, reviewReference]);
  return { mode: write ? 'write' : 'dry-run', id, from: row.reviewStatus, to: reviewStatus, previousReference: row.reviewReference, reviewReference };
}
