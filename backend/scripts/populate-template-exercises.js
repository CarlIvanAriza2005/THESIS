// Deterministic template catalog population. Dry run by default: plans every
// connective/level cell inside a read-only transaction and prints a summary.
//   node --env-file=.env scripts/populate-template-exercises.js [--per-cell N] [--write]
// --write commits. Review the plan and the target DATABASE_URL first.
import { createPool } from '../src/persistence/pool.js';
import { populateTemplateCatalog } from '../src/persistence/store-template-exercises.js';

const args = process.argv.slice(2);
const write = args.includes('--write');
const perCellIndex = args.indexOf('--per-cell');
const limit = perCellIndex === -1 ? Infinity : Number(args[perCellIndex + 1]);
if (limit !== Infinity && (!Number.isInteger(limit) || limit < 1)) throw new Error('--per-cell requires a positive integer.');
const unknown = args.filter((arg, i) => !['--write', '--per-cell'].includes(arg) && (perCellIndex === -1 || i !== perCellIndex + 1));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);

const pool = createPool();
try {
  console.log(JSON.stringify(await populateTemplateCatalog(pool, { limit, write }), null, 2));
} finally { await pool.end(); }
