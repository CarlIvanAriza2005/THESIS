// Exports pseudonymized remediation-v2 measurements for research analysis.
//   node --env-file=.env scripts/export-remediation-metrics.js [--out DIR] [--all-students-for-testing]
// Reads in a READ ONLY transaction. By default only students with a recorded
// research consent are included (requires migration 009). Set EXPORT_PSEUDONYM_KEY
// (16+ characters) for pseudonyms that stay stable across exports. Output goes to
// <repo>/exports/ by default, which Git ignores. Handle exported files as research data.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createPool } from '../src/persistence/pool.js';
import { collectRemediationExport, toCsv } from '../src/analysis/remediation-export.js';

const args = process.argv.slice(2);
const includeAllStudents = args.includes('--all-students-for-testing');
const outIndex = args.indexOf('--out');
if (outIndex !== -1 && !args[outIndex + 1]) throw new Error('--out requires a directory.');
const unknown = args.filter((a, i) => !['--all-students-for-testing', '--out'].includes(a) && (outIndex === -1 || i !== outIndex + 1));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const pseudonymKey = process.env.EXPORT_PSEUDONYM_KEY?.trim() || undefined;
if (pseudonymKey && pseudonymKey.length < 16) throw new Error('EXPORT_PSEUDONYM_KEY must be at least 16 characters.');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = outIndex !== -1 ? args[outIndex + 1] : join(fileURLToPath(new URL('../../exports/', import.meta.url)), `remediation-${stamp}`);

const pool = createPool();
try {
  const data = await collectRemediationExport(pool, { pseudonymKey, includeAllStudents });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'episodes.csv'), toCsv(data.episodes));
  writeFileSync(join(out, 'students.csv'), toCsv(data.students));
  writeFileSync(join(out, 'summary.json'), JSON.stringify(data.summary, null, 2) + '\n');
  console.log(`Exported ${data.summary.studentCount} students and ${data.summary.episodeCount} episodes to ${out} (${data.summary.cohort}).`);
} finally { await pool.end(); }
