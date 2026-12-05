// Exports pseudonymized research data (remediation-v2 measures and Chapter 4 inputs).
//   node --env-file=.env scripts/export-remediation-metrics.js [--out DIR] [--test-accounts FILE] [--all-students-for-testing]
// Reads in a READ ONLY transaction. By default only students with a recorded
// research consent are included (requires migration 009). Set EXPORT_PSEUDONYM_KEY
// (16+ characters) for pseudonyms that stay stable across exports. Output goes to
// <repo>/exports/ by default, which Git ignores. Handle exported files as research data.
// Files: students.csv, episodes.csv, test-items.csv (correct/incorrect per item and its
// connective; no formulas or answers), cta_responses.csv (archive only: the CTA was removed from the study on 2026-12-05
// and is no longer analysed; the ordered-choice CTA: one row per
// question per submitted attempt: participant code, task, question id, option id chosen, level,
// displayed position, seconds), violations.csv (counts per misconception), timings.csv
// (per-question active time, time to first answer, answer changes), test-flags.csv (per test:
// all answers the same / strictly alternating; the answers themselves never leave), summary.json.
// test-items.csv also gives each item's number of intermediate steps (for the RTE threshold).
// test-violations.csv (mistake codes found in submitted tests, counts per test), mastery.csv (mastered
// or not per connective), practice-by-connective.csv (practice attempts and correct answers per
// connective). Admin accounts are never exported.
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
const valued = ['--out', '--test-accounts'];
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
for (const flag of valued) if (args.includes(flag) && !valueOf(flag)) throw new Error(`${flag} requires a value.`);
const unknown = args.filter((a, i) => !['--all-students-for-testing', ...valued].includes(a) && !valued.includes(args[i - 1]));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const pseudonymKey = process.env.EXPORT_PSEUDONYM_KEY?.trim() || undefined;
if (pseudonymKey && pseudonymKey.length < 16) throw new Error('EXPORT_PSEUDONYM_KEY must be at least 16 characters.');
const listFile = flag => (valueOf(flag) ? readFileSync(valueOf(flag), 'utf8').split(/\r?\n/).map(l => l.replace(/#.*/, '').trim()).filter(Boolean) : []);
const testAccounts = listFile('--test-accounts');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = valueOf('--out') ?? join(fileURLToPath(new URL('../../exports/', import.meta.url)), `remediation-${stamp}`);

const pool = createPool();
try {
  const data = await collectRemediationExport(pool, { pseudonymKey, includeAllStudents, testAccounts });
  mkdirSync(out, { recursive: true });
  for (const [file, rows] of [['episodes.csv', data.episodes], ['students.csv', data.students], ['test-items.csv', data.testItems],
    ['cta_responses.csv', data.ctaResponses], ['violations.csv', data.violations], ['timings.csv', data.timings], ['test-flags.csv', data.testFlags],
    ['test-violations.csv', data.testViolations], ['mastery.csv', data.mastery], ['practice-by-connective.csv', data.practiceByConnective]]) writeFileSync(join(out, file), toCsv(rows));
  writeFileSync(join(out, 'summary.json'), JSON.stringify(data.summary, null, 2) + '\n');
  console.log(`Exported ${data.summary.studentCount} students and ${data.summary.episodeCount} episodes to ${out} (${data.summary.cohort}). ` +
    `Test accounts: ${data.summary.testAccounts.matched} of ${data.summary.testAccounts.listed} listed matched; ` +
    `${data.summary.testAccounts.byEmailPrefix} flagged by the "${data.summary.testAccounts.emailPrefix}" email prefix.`);
} finally { await pool.end(); }
