// Read-only decision C1 audit of a database's active practice catalog: lists any practice
// exercise (any origin) whose formula is identical or logically equivalent to a formal test
// item. Exits with status 1 if there is one. Never prints test formulas or answers.
//   node --env-file=.env scripts/c1-practice-audit.js
import { createPool } from '../src/persistence/pool.js';
import { practiceC1Violations } from '../src/persistence/practice-retirement.js';

const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
const pool = createPool();
try {
  const violations = await practiceC1Violations(pool);
  console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}. Decision C1 audit of active practice: ${violations.length ? `${violations.length} violation(s)` : 'clean'}.`);
  for (const v of violations) console.log(`  ${v.exerciseId} ${v.version} ${v.formula} (${v.connective} L${v.level}): ${v.relation} to ${v.setId} #${v.position}`);
  if (violations.length) process.exitCode = 1;
} finally { await pool.end(); }
