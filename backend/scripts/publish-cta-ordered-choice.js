// Publishes the ordered-choice CTA (docs/cta-ordered-choice-v2.json) and retires the current one.
//   node --env-file=.env scripts/publish-cta-ordered-choice.js            # dry run (READ ONLY)
//   node --env-file=.env scripts/publish-cta-ordered-choice.js --write
// Recorded as author-reviewed (author decision 2026-11-25) with the adviser's review pending; no
// adviser approval is recorded. Change the status later with scripts/set-cta-review-status.js.
import { readFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { publishOrderedChoice } from '../src/persistence/cta-ordered-publication.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => a !== '--write');
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const raw = JSON.parse(readFileSync(new URL('../../docs/cta-ordered-choice-v2.json', import.meta.url), 'utf8'));
const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}.`);
const pool = createPool();
try {
  const r = await publishOrderedChoice(pool, raw, { write: args.includes('--write'),
    reviewReference: 'Reviewed by the author on 2026-11-25; the thesis adviser\'s review is pending.' });
  console.log(JSON.stringify(r, null, 2));
} finally { await pool.end(); }
