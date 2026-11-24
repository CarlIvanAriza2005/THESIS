import { validateInstrument } from '../domain/cta/instrument.js';
import { RESEARCH_REVIEW_STATUSES, isResearchReviewStatus } from '../domain/cta/review-status.js';

// Publishes a reviewed CTA instrument for research use. The review status must be
// 'adviser-approved' (the adopted design) or 'expert-approved' (compatibility), and is stored
// as given, so submissions record which review the instrument had. Pending content goes
// through the pilot setup instead. An existing instrument ID is never overwritten.
// dryRun: run every check (including that the ID is free) and return what would be
// published, without writing.
export async function publishCTAInstrument(pool, raw, { dryRun = false } = {}) {
  if (!isResearchReviewStatus(raw?.reviewStatus)) {
    throw new Error(`Publishing for research requires reviewStatus ${RESEARCH_REVIEW_STATUSES.map(s => `"${s}"`).join(' or ')} and actual review evidence. Use the pilot setup for pending content.`);
  }
  const input = validateInstrument(raw);
  const plan = { id: input.id, reviewStatus: raw.reviewStatus, reviewReference: input.reviewReference,
    rubricVersion: input.rubricVersion, tasks: input.tasks.length };
  if (dryRun) {
    if ((await pool.query('SELECT 1 FROM cta_instruments WHERE id = $1', [input.id])).rows.length) {
      throw new Error(`Instrument ${input.id} already exists; existing instruments are never overwritten.`);
    }
    return { ...plan, dryRun: true };
  }
  await pool.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status)
    VALUES ($1, $2, $3, $4, $5, $6)`, [input.id, JSON.stringify(input.tasks), input.rubricVersion,
    JSON.stringify(input.rubricDescriptors), input.reviewReference, raw.reviewStatus]);
  return { ...plan, dryRun: false };
}
