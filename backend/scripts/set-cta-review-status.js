// Changes a CTA instrument's review status, e.g. once the thesis adviser has reviewed v2:
//   node --env-file=.env scripts/set-cta-review-status.js <instrumentId> <status> "<review reference>"   # dry run
//   node --env-file=.env scripts/set-cta-review-status.js <instrumentId> <status> "<review reference>" --write
// status: pending-expert-review | adviser-approved | expert-approved | author-reviewed.
// The review reference must state the actual review (who and when, as reported by the author);
// never record an approval that has not happened. Attempts keep the status they started under.
import { createPool } from '../src/persistence/pool.js';
import { setCTAReviewStatus } from '../src/persistence/cta-ordered-publication.js';

const args = process.argv.slice(2), write = args.includes('--write');
const [id, status, reference] = args.filter(a => a !== '--write');
if (!id || !status || !reference) throw new Error('Usage: set-cta-review-status.js <instrumentId> <status> "<review reference>" [--write]');
const pool = createPool();
try { console.log(JSON.stringify(await setCTAReviewStatus(pool, id, status, reference, { write }), null, 2)); } finally { await pool.end(); }
