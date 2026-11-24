// Exports pseudonymized research data (remediation-v2 measures and Chapter 4 inputs).
//   node --env-file=.env scripts/export-remediation-metrics.js [--out DIR] [--test-accounts FILE] [--pilot-accounts FILE] [--all-students-for-testing]
// Reads in a READ ONLY transaction. By default only students with a recorded
// research consent are included (requires migration 009). Set EXPORT_PSEUDONYM_KEY
// (16+ characters) for pseudonyms that stay stable across exports. Output goes to
// <repo>/exports/ by default, which Git ignores. Handle exported files as research data.
// Files: students.csv, episodes.csv, test-items.csv (correct/incorrect per item and its
// connective; no formulas or answers), cta.csv (one row per rater per submission: raw total
// of the 12 criterion scores), violations.csv (counts per misconception), timings.csv
// (per-question active time, time to first answer, answer changes), test-flags.csv (per test:
// all answers the same / strictly alternating; the answers themselves never leave), summary.json.
// --pilot-accounts FILE: the pilot's emails or student IDs, same format; exported only as
// students.csv pilotAccount=true. Their timings set the Response Time Effort thresholds.
// --test-accounts FILE: one email or student ID per line (# comments allowed). Matched here,
// in the database, and exported only as students.csv testAccount=true for the analysis to drop.
// Accounts whose email starts with "e2e-test-" (browser-spec accounts) are always flagged too.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createPool } from '../src/persistence/pool.js';
import { collectRemediationExport, toCsv } from '../src/analysis/remediation-export.js';

const args = process.argv.slice(2);
const includeAllStudents = args.includes('--all-students-for-testing');
const valued = ['--out', '--test-accounts', '--pilot-accounts'];
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
for (const flag of valued) if (args.includes(flag) && !valueOf(flag)) throw new Error(`${flag} requires a value.`);
const unknown = args.filter((a, i) => !['--all-students-for-testing', ...valued].includes(a) && !valued.includes(args[i - 1]));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const pseudonymKey = process.env.EXPORT_PSEUDONYM_KEY?.trim() || undefined;
if (pseudonymKey && pseudonymKey.length < 16) throw new Error('EXPORT_PSEUDONYM_KEY must be at least 16 characters.');
const listFile = flag => (valueOf(flag) ? readFileSync(valueOf(flag), 'utf8').split(/\r?\n/).map(l => l.replace(/#.*/, '').trim()).filter(Boolean) : []);
const testAccounts = listFile('--test-accounts'), pilotAccounts = listFile('--pilot-accounts');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = valueOf('--out') ?? join(fileURLToPath(new URL('../../exports/', import.meta.url)), `remediation-${stamp}`);

const pool = createPool();
try {
  const data = await collectRemediationExport(pool, { pseudonymKey, includeAllStudents, testAccounts, pilotAccounts });
  mkdirSync(out, { recursive: true });
  for (const [file, rows] of [['episodes.csv', data.episodes], ['students.csv', data.students], ['test-items.csv', data.testItems],
    ['cta.csv', data.cta], ['violations.csv', data.violations], ['timings.csv', data.timings], ['test-flags.csv', data.testFlags]]) writeFileSync(join(out, file), toCsv(rows));
  writeFileSync(join(out, 'summary.json'), JSON.stringify(data.summary, null, 2) + '\n');
  console.log(`Exported ${data.summary.studentCount} students and ${data.summary.episodeCount} episodes to ${out} (${data.summary.cohort}). ` +
    `Test accounts: ${data.summary.testAccounts.matched} of ${data.summary.testAccounts.listed} listed matched; ` +
    `${data.summary.testAccounts.byEmailPrefix} flagged by the "${data.summary.testAccounts.emailPrefix}" email prefix. ` +
    `Pilot accounts: ${data.summary.pilotAccounts.matched} of ${data.summary.pilotAccounts.listed} listed matched.`);
} finally { await pool.end(); }
