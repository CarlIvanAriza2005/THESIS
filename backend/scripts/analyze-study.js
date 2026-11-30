// Chapter 4 analysis (manuscript 3.8.3). Read-only: reads files, never a database.
//   node scripts/analyze-study.js --export DIR [--questionnaire FILE] [--questionnaire-map FILE]
//        [--out DIR] [--title TEXT] [--banner TEXT] [--include-converted]
// --include-converted (author decision 2026-11-29, adviser-approved; the admin dashboard does the
//   same): a participant without a study-form session of a kind is analysed on their older-version
//   session (v3, v5), converted by proportion; listed in 4.1 and left out of per-level and KR-20.
// --export: a research export (scripts/export-remediation-metrics.js): students.csv,
//   test-items.csv, cta_responses.csv, violations.csv, episodes.csv, and (optional) timings.csv and
//   test-flags.csv for the effort screening (thresholds: 2 s + 1 s per intermediate step, from
//   test-items.csv). Optional: test-violations.csv (mistake codes per test phase) and mastery.csv
//   (mastery per connective). Test accounts are flagged there
//   (export --test-accounts test-accounts.txt, plus every account whose email starts with
//   "e2e-test-", the browser specs' accounts) and dropped here.
// --questionnaire: respondent,form,A1..A30,B1..B60 (form = student or expert; 1-5, blank if not asked).
// --questionnaire-map: item,subcharacteristic,dimension (from the instrument; needed for
//   sub-characteristic and dimension means and for alpha).
// Writes chapter4-report.md and chapter4-results.json (default: <repo>/exports/analysis-<timestamp>/).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../src/analysis/csv.js';
import { analyzeStudy } from '../src/analysis/study-analysis.js';
import { renderStudyReport } from '../src/analysis/study-report.js';

const args = process.argv.slice(2);
const valued = ['--export', '--questionnaire', '--questionnaire-map', '--out', '--title', '--banner'];
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
for (const flag of valued) if (args.includes(flag) && !valueOf(flag)) throw new Error(`${flag} requires a value.`);
const switches = ['--include-converted'];
const unknown = args.filter((a, i) => !valued.includes(a) && !switches.includes(a) && !valued.includes(args[i - 1]));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
if (!valueOf('--export')) throw new Error('Usage: analyze-study.js --export DIR [options]; see the header of this file.');

const exportDir = resolve(valueOf('--export'));
const csvIn = (file, required = false) => {
  if (!existsSync(file)) { if (required) throw new Error(`Missing ${file}`); return []; }
  return parseCsv(readFileSync(file, 'utf8'));
};
const optional = flag => (valueOf(flag) ? csvIn(resolve(valueOf(flag)), true) : null);
const inputs = {
  students: csvIn(join(exportDir, 'students.csv'), true),
  testItems: csvIn(join(exportDir, 'test-items.csv')),
  ctaResponses: csvIn(join(exportDir, 'cta_responses.csv')),
  testViolations: csvIn(join(exportDir, 'test-violations.csv')),
  mastery: csvIn(join(exportDir, 'mastery.csv')),
  violations: csvIn(join(exportDir, 'violations.csv')),
  episodes: csvIn(join(exportDir, 'episodes.csv')),
  timings: csvIn(join(exportDir, 'timings.csv')),
  testFlags: csvIn(join(exportDir, 'test-flags.csv')),
  questionnaire: optional('--questionnaire'),
  questionnaireMap: optional('--questionnaire-map'),
};
if (!inputs.students.length) throw new Error('students.csv has no rows.');
if (inputs.students[0].testAccount === undefined) {
  console.warn('Warning: students.csv has no testAccount column; export with --test-accounts so test accounts can be excluded.');
}

const results = analyzeStudy(inputs, { convertOtherVersions: args.includes('--include-converted') });
const used = ['export', ...['questionnaire', 'questionnaireMap'].filter(k => inputs[k])];
const report = renderStudyReport(results, { title: valueOf('--title') ?? 'Chapter 4 results', banner: valueOf('--banner') ?? null, inputs: used });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = resolve(valueOf('--out') ?? join(fileURLToPath(new URL('../../exports/', import.meta.url)), `analysis-${stamp}`));
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'chapter4-report.md'), report);
writeFileSync(join(out, 'chapter4-results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), inputs: used, results }, null, 2) + '\n');
console.log(`Analysed ${results.sample.analysed} participants (${results.sample.testAccountsExcluded} test accounts excluded; ` +
  `${results.effort.flagged.length} flagged by the effort screening); ` +
  `${results.sample.completeDatasets} complete datasets. Wrote ${join(out, 'chapter4-report.md')} and chapter4-results.json.`);
