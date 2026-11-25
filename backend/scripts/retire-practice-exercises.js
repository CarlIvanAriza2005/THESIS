// Applies src/config/retired-practice-exercises.js to the database: withdraws listed items and
// listed versions (for example every AI-generated exercise, ai-rule-validated-*) from practice (exercises.retired_at / retired_reason). Rows and attempts are kept.
//   node --env-file=.env scripts/retire-practice-exercises.js            # dry run (READ ONLY)
//   node --env-file=.env scripts/retire-practice-exercises.js --write
// Then reports the decision C1 audit of the active practice catalog.
import { createPool } from '../src/persistence/pool.js';
import { retirePracticeExercises, practiceC1Violations } from '../src/persistence/practice-retirement.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => a !== '--write');
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}. Mode: ${write ? 'WRITE' : 'dry run (read only)'}.`);
const pool = createPool();
try {
  const result = await retirePracticeExercises(pool, { write });
  for (const { entry, matches } of result.report) {
    console.log(`\n${entry.version} ${entry.formula} ${JSON.stringify(entry.variableAssignment)} (${entry.source})`);
    console.log(`  reason: ${entry.reason}`);
    if (!matches.length) console.log('  no matching row in this database');
    for (const m of matches) console.log(`  ${m.id}: ${m.alreadyRetired ? 'already retired' : write ? 'retired now' : 'would be retired'}; attempts kept: ${m.attempts}`);
  }
  for (const { entry, matches } of result.versionReport) {
    console.log(`\nEvery version starting with ${entry.versionPrefix} (reason: ${entry.reason})`);
    if (!matches.length) console.log('  no matching row in this database');
    for (const m of matches) console.log(`  ${m.id} ${m.version} ${m.formula}: ${m.alreadyRetired ? 'already retired' : write ? 'retired now' : 'would be retired'}; attempts kept: ${m.attempts}${m.inTestSet ? '; also a formal test item (tests use their own snapshot and are unchanged)' : ''}`);
  }
  console.log(`\nRows retired by this run: ${result.retired}.`);
  const violations = await practiceC1Violations(pool);
  console.log(`Decision C1 audit of active practice: ${violations.length ? `${violations.length} violation(s)` : 'clean'}.`);
  for (const v of violations) console.log(`  ${v.exerciseId} ${v.version} ${v.formula} (${v.connective} L${v.level}): ${v.relation} to ${v.setId} #${v.position}`);
} finally { await pool.end(); }
