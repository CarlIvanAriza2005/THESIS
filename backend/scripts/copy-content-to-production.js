// Copies instructional content (exercises, test_sets, reserved_test_items, cta_instruments,
// and exercise-generation ai_generation_logs) from the staging database to an EMPTY target.
//   node --env-file=.env scripts/copy-content-to-production.js                    # dry run (changes nothing)
//   node --env-file=.env scripts/copy-content-to-production.js --write            # migrate target, then copy
//   ... [--target-env-file .env.production]                                      # default shown
// Source is DATABASE_URL from --env-file. Target is DATABASE_URL inside the target env file,
// which is read here and never printed. Refuses if the target has any students or content.
// Only host and database names are printed, never credentials.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';
import { copyContent } from '../src/persistence/copy-content.js';
import { practiceC1Violations } from '../src/persistence/practice-retirement.js';

const args = process.argv.slice(2);
const fileIndex = args.indexOf('--target-env-file');
const targetFile = fileIndex === -1 ? '.env.production' : args[fileIndex + 1];
const unknown = args.filter((a, i) => !['--write', '--target-env-file'].includes(a) && i !== fileIndex + 1);
if (unknown.length || !targetFile) throw new Error(`Unknown or incomplete arguments: ${args.join(' ')}`);
const write = args.includes('--write');

const sourceUrl = process.env.DATABASE_URL;
if (!sourceUrl) throw new Error('Source DATABASE_URL must be configured (use --env-file=.env).');
const targetUrl = parseEnv(readFileSync(new URL(`../${targetFile}`, import.meta.url), 'utf8')).DATABASE_URL;
if (!targetUrl) throw new Error(`${targetFile} has no DATABASE_URL.`);
const where = url => { const u = new URL(url); return `${u.hostname}/${u.pathname.slice(1)}`; };
if (where(sourceUrl) === where(targetUrl)) throw new Error('Source and target URLs name the same database.');

console.log(`Source: ${where(sourceUrl)}\nTarget: ${where(targetUrl)} (from ${targetFile})\nMode:   ${write ? 'WRITE' : 'dry run'}`);
const sourcePool = new pg.Pool({ connectionString: sourceUrl, connectionTimeoutMillis: 5000, max: 1 });
const targetPool = new pg.Pool({ connectionString: targetUrl, connectionTimeoutMillis: 10000, max: 1 });
try {
  // Decision C1: production never receives a practice item that overlaps a formal test item.
  const violations = await practiceC1Violations(sourcePool);
  if (violations.length) {
    throw new Error(`Source has ${violations.length} active practice item(s) identical or equivalent to a test item (decision C1): ` +
      `${violations.map(v => `${v.exerciseId} -> ${v.setId} #${v.position}`).join(", ")}. Retire them first (scripts/retire-practice-exercises.js).`);
  }
  console.log("Decision C1 audit of source practice: clean.");
  const r = await copyContent({ sourcePool, targetPool, write });
  console.log(`Migrations: source ${r.sourceMigrations}, target ${r.targetMigrations}` +
    (r.pendingOnTarget.length ? ` (pending on target: ${r.pendingOnTarget.join(', ')})` : ''));
  for (const p of r.plan) {
    console.log(`  ${p.table.padEnd(20)} ${String(p.rows).padStart(5)} rows` +
      (p.where === 'TRUE' ? '' : `  [${p.where}]`) + (write ? `  copied ${p.copied}, digest ok` : ''));
  }
  console.log(write ? 'Committed.' : 'Dry run: nothing changed. Rerun with --write to migrate the target and copy.');
} finally { await Promise.all([sourcePool.end(), targetPool.end()]); }
