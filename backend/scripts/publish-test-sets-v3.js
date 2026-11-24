// Publishes the 15-item pretest-v3 / posttest-v3 sets and retires the 25-item v2 sets.
//   node --env-file=.env scripts/publish-test-sets-v3.js                 # dry run (READ ONLY)
//   node --env-file=.env scripts/publish-test-sets-v3.js --write [--allow-v2-sessions]
// Write only after the adviser has reviewed the five new Level 2 items (docs/test-sets-v3.md).
// Write mode records the sets in docs/published-test-sets-v3.json. Answers are never printed.
import { writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { publishTestSetsV3 } from '../src/persistence/publish-test-sets-v3.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => !['--write', '--allow-v2-sessions'].includes(a));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const pool = createPool();
try {
  const r = await publishTestSetsV3(pool, { write, allowV2Sessions: args.includes('--allow-v2-sessions') });
  const view = items => items.map((i, n) => `${String(n + 1).padStart(2)}. ${i.formula}  ${Object.entries(i.variableAssignment).map(([k, v]) => `${k}=${v ? 'T' : 'F'}`).join(' ')}  (${i.version})`);
  console.log(`Mode: ${r.mode}. New exercise rows: ${r.newExercises}. Reservations: ${r.reservations}. Retires: ${r.retires.join(', ') || 'nothing'}.`);
  console.log(`Sessions already on v2 sets: ${r.v2Sessions.length ? JSON.stringify(r.v2Sessions) : 'none'}`);
  console.log(`Active practice items checked under C1: ${r.practiceChecked}; newly excluded by the new items: ${r.newlyExcluded.length}` +
    (r.newlyExcluded.length ? `\n${r.newlyExcluded.map(e => `  ${e.id} ${e.formula} (${e.targetConnective}) ~ ${e.collidesWith}`).join('\n')}` : ''));
  for (const kind of ['pretest', 'posttest']) console.log(`\n${r.sets[kind]} (${r[kind].length} items)\n${view(r[kind]).join('\n')}`);
  if (write) {
    writeFileSync(new URL('../../docs/published-test-sets-v3.json', import.meta.url),
      JSON.stringify({ setIds: r.sets, retired: r.retires, pretest: r.pretest, posttest: r.posttest }, null, 2));
    console.log('\nWrote docs/published-test-sets-v3.json');
  }
} finally { await pool.end(); }
