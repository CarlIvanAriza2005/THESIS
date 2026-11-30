// Publishes the 20-item pretest-v6 / posttest-v6 sets (the v4 forms again) and retires v5
// (and v3/v4 if still active) (author decision 2026-11-26: back from 15 to 20 items).
//   node --env-file=.env scripts/publish-test-sets-v6.js                 # dry run (READ ONLY)
//   node --env-file=.env scripts/publish-test-sets-v6.js --write [--allow-retired-sessions]
// Earlier sessions are never rescored: they keep their raw score out of 15 (shown converted to
// /20 on screens, labelled). Write mode records the sets in docs/published-test-sets-v6.json.
// Answers are never printed.
import { writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { publishTestSetsV6 } from '../src/persistence/publish-test-sets-v6.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => !['--write', '--allow-retired-sessions'].includes(a));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}.`);
const pool = createPool();
try {
  const r = await publishTestSetsV6(pool, { write, allowRetiredSessions: args.includes('--allow-retired-sessions') });
  const view = items => items.map((i, n) => `${String(n + 1).padStart(2)}. ${i.formula}  ${Object.entries(i.variableAssignment).map(([k, v]) => `${k}=${v ? 'T' : 'F'}`).join(' ')}  (${i.version})`);
  console.log(`Mode: ${r.mode}. New exercise rows: ${r.newExercises}. New reservations: ${r.newReservations}. Retires: ${r.retires.join(', ') || 'nothing'}.`);
  console.log(`Sessions already on the sets to retire (kept, raw scores unchanged): ${r.retiredSessions.length ? JSON.stringify(r.retiredSessions) : 'none'}`);
  console.log(`True answers per form (expected 10 of 20): pretest ${r.trueCount.pretest}, posttest ${r.trueCount.posttest}.`);
  console.log(`Active practice items checked under C1: ${r.practiceChecked}; newly excluded: ${r.newlyExcluded.length}` +
    (r.newlyExcluded.length ? `\n${r.newlyExcluded.map(e => `  ${e.id} ${e.formula} (${e.targetConnective}) ~ ${e.collidesWith}`).join('\n')}` : ''));
  for (const kind of ['pretest', 'posttest']) console.log(`\n${r.sets[kind]} (${r[kind].length} items)\n${view(r[kind]).join('\n')}`);
  if (write) {
    writeFileSync(new URL('../../docs/published-test-sets-v6.json', import.meta.url),
      JSON.stringify({ setIds: r.sets, retired: r.retires, pretest: r.pretest, posttest: r.posttest }, null, 2));
    console.log('\nWrote docs/published-test-sets-v6.json');
  }
} finally { await pool.end(); }
