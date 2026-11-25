// Publishes the 15-item pretest-v5 / posttest-v5 sets and retires v4 (and v3 if still active)
// (author decision changed on 2026-11-25: the ten v1 items plus five Level 3 items from v2).
//   node --env-file=.env scripts/publish-test-sets-v5.js                 # dry run (READ ONLY)
//   node --env-file=.env scripts/publish-test-sets-v5.js --write [--allow-v4-sessions]
// Write mode records the sets in docs/published-test-sets-v5.json. Answers are never printed.
import { writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { publishTestSetsV5 } from '../src/persistence/publish-test-sets-v5.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => !['--write', '--allow-v4-sessions'].includes(a));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}.`);
const pool = createPool();
try {
  const r = await publishTestSetsV5(pool, { write, allowV4Sessions: args.includes('--allow-v4-sessions') });
  const view = items => items.map((i, n) => `${String(n + 1).padStart(2)}. ${i.formula}  ${Object.entries(i.variableAssignment).map(([k, v]) => `${k}=${v ? 'T' : 'F'}`).join(' ')}  (${i.version})`);
  console.log(`Mode: ${r.mode}. New exercise rows: ${r.newExercises}. New reservations: ${r.newReservations}. Retires: ${r.retires.join(', ') || 'nothing'}.`);
  console.log(`Sessions already on the sets to retire: ${r.retiredSessions.length ? JSON.stringify(r.retiredSessions) : 'none'}`);
  console.log(`True answers per form (expected 8 of 15): pretest ${r.trueCount.pretest}, posttest ${r.trueCount.posttest}.`);
  console.log(`Active practice items checked under C1: ${r.practiceChecked}; newly excluded by the Level 3 items: ${r.newlyExcluded.length}` +
    (r.newlyExcluded.length ? `\n${r.newlyExcluded.map(e => `  ${e.id} ${e.formula} (${e.targetConnective}) ~ ${e.collidesWith}`).join('\n')}` : ''));
  for (const kind of ['pretest', 'posttest']) console.log(`\n${r.sets[kind]} (${r[kind].length} items)\n${view(r[kind]).join('\n')}`);
  if (write) {
    writeFileSync(new URL('../../docs/published-test-sets-v5.json', import.meta.url),
      JSON.stringify({ setIds: r.sets, retired: r.retires, pretest: r.pretest, posttest: r.posttest }, null, 2));
    console.log('\nWrote docs/published-test-sets-v5.json');
  }
} finally { await pool.end(); }
