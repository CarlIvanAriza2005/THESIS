// Publishes the 25-item pretest-v2 / posttest-v2 sets and retires the 10-item v1 sets.
//   node --env-file=.env scripts/publish-test-sets-v2.js                 # dry run (READ ONLY)
//   node --env-file=.env scripts/publish-test-sets-v2.js --write [--allow-v1-sessions]
// Run migrations first (011 adds test_sets.retired_at). Write mode records the sets in
// docs/published-test-sets-v2.json. Answers are never printed.
import { writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { publishTestSetsV2 } from '../src/persistence/publish-test-sets-v2.js';

const args = process.argv.slice(2);
const unknown = args.filter(a => !['--write', '--allow-v1-sessions'].includes(a));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const pool = createPool();
try {
  const r = await publishTestSetsV2(pool, { write, allowV1Sessions: args.includes('--allow-v1-sessions') });
  const view = items => items.map((i, n) => `${String(n + 1).padStart(2)}. ${i.formula}  ${Object.entries(i.variableAssignment).map(([k, v]) => `${k}=${v ? 'T' : 'F'}`).join(' ')}  (${i.version})`);
  console.log(`Mode: ${r.mode}. New exercise rows: ${r.newExercises}. Reservations: ${r.reservations}. Retires: ${r.retires.join(', ')}.`);
  console.log(`Sessions already on v1 sets: ${r.v1Sessions.length ? JSON.stringify(r.v1Sessions) : 'none'}`);
  for (const kind of ['pretest', 'posttest']) console.log(`\n${r.sets[kind]} (${r[kind].length} items)\n${view(r[kind]).join('\n')}`);
  if (write) {
    writeFileSync(new URL('../../docs/published-test-sets-v2.json', import.meta.url),
      JSON.stringify({ setIds: r.sets, retired: r.retires, pretest: r.pretest, posttest: r.posttest }, null, 2));
    console.log('\nWrote docs/published-test-sets-v2.json');
  }
} finally { await pool.end(); }
