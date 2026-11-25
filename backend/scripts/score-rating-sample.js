// Scores completed AI Output Quality rating sheets against a packet's key.json.
//   node scripts/score-rating-sample.js --sample ../docs/ai-rating-sample R1.csv [more.csv ...] [--expected-raters N] [--write]
// Each sheet is rating-sheet.csv filled in by a rater (code R1, ...). The adopted design has one
// rater, the thesis adviser (default 1); agreement is reported only for two or more raters.
// Refuses incomplete or invalid ratings and lists every problem. Prints the results;
// --write also saves results.md and results.json in the sample folder.
// No database and no network.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, basename } from 'node:path';
import { parseRatings, scoreRatings, resultsMarkdown } from '../src/analysis/score-ratings.js';
import { EXPECTED_RATERS } from '../src/analysis/rating-rubric.js';

const args = process.argv.slice(2);
const valued = ['--sample', '--expected-raters'];
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
const flags = ['--write', ...valued];
const files = args.filter((a, i) => !flags.includes(a) && !valued.includes(args[i - 1]));
const sample = valueOf('--sample');
if (!sample || !files.length) throw new Error('Usage: --sample <folder with key.json> <ratings.csv> [more.csv ...] [--expected-raters N] [--write]');
const expectedRaters = Number(valueOf('--expected-raters') ?? EXPECTED_RATERS);
if (!Number.isInteger(expectedRaters) || expectedRaters < 1) throw new Error('--expected-raters must be a positive integer.');

const key = JSON.parse(readFileSync(join(resolve(sample), 'key.json'), 'utf8'));
const sheets = files.map(f => ({ name: basename(f), text: readFileSync(resolve(f), 'utf8') }));
const result = scoreRatings(parseRatings(sheets, key, { expectedRaters }), key);
const markdown = resultsMarkdown(result);
console.log(markdown);
if (args.includes('--write')) {
  writeFileSync(join(resolve(sample), 'results.md'), markdown);
  writeFileSync(join(resolve(sample), 'results.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(`Wrote results.md and results.json to ${sample}`);
}
