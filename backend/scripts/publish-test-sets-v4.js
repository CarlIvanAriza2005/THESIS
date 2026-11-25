// Publishes the 20-item pretest-v4 / posttest-v4 sets and retires the 15-item v3 sets
// (author decision 2026-11-25: the 15 Level 2 items of v3 plus five Level 3 items from v2).
//   node --env-file=.env scripts/publish-test-sets-v4.js                 # dry run (READ ONLY)
//   node --env-file=.env scripts/publish-test-sets-v4.js --write [--allow-v3-sessions]
// Write mode records the sets in docs/published-test-sets-v4.json. Answers are never printed.
import { writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { publishTestSetsV4 } from '../src/persistence/publish-test-sets-v4.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => !['--write', '--allow-v3-sessions'].includes(a));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}.`);
const pool = createPool();
try {
  const r = await publishTestSetsV4(pool, { write, allowV3Sessions: args.includes('--allow-v3-sessions') });
  const view = items => items.map((i, n) => `${String(n + 1).padStart(2)}. ${i.formula}  ${Object.entries(i.variableAssignment).map(([k, v]) => `${k}=${v ? 'T' : 'F'}`).join(' ')}  (${i.version})`);
  console.log(`Mode: ${r.mode}. New exercise rows: ${r.newExercises}. New reservations: ${r.newReservations}. Retires: ${r.retires.join(', ') || 'nothing'}.`);
  console.log(`Sessions already on v3 sets: ${r.v3Sessions.length ? JSON.stringify(r.v3Sessions) : 'none'}`);
  console.log(`True answers per form (expected 10 of 20): pretest ${r.trueCount.pretest}, posttest ${r.trueCount.posttest}.`);
  console.log(`Active practice items checked under C1: ${r.practiceChecked}; newly excluded by the Level 3 items: ${r.newlyExcluded.length}` +
    (r.newlyExcluded.length ? `\n${r.newlyExcluded.map(e => `  ${e.id} ${e.formula} (${e.targetConnective}) ~ ${e.collidesWith}`).join('\n')}` : ''));
  for (const kind of ['pretest', 'posttest']) console.log(`\n${r.sets[kind]} (${r[kind].length} items)\n${view(r[kind]).join('\n')}`);
  if (write) {
    writeFileSync(new URL('../../docs/published-test-sets-v4.json', import.meta.url),
      JSON.stringify({ setIds: r.sets, retired: r.retires, pretest: r.pretest, posttest: r.posttest }, null, 2));
    console.log('\nWrote docs/published-test-sets-v4.json');
  }
} finally { await pool.end(); }
