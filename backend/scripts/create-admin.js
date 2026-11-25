// Creates an admin account for the read-only dashboard (author decision 2026-11-25).
//   npm run admin:create -- --email admin@example.com [--update-password]
// The password comes only from ADMIN_PASSWORD in backend/.env (12-72 characters) and is never
// printed. Idempotent: an existing admin is left unchanged unless --update-password is given.
// Refuses an email that already belongs to a student account.
import { createPool } from '../src/persistence/pool.js';
import { createAdmin } from '../src/persistence/admin-accounts.js';

const args = process.argv.slice(2);
const at = args.indexOf('--email');
const email = at === -1 ? undefined : args[at + 1];
const unknown = args.filter((a, i) => !(a === '--email' || (i === at + 1 && at !== -1) || a === '--update-password'));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
if (!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in backend/.env (it is never printed).');
const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}.`);
const pool = createPool();
try {
  const r = await createAdmin(pool, { email, password: process.env.ADMIN_PASSWORD, updatePassword: args.includes('--update-password') });
  console.log({ created: `Created admin ${r.email}.`, exists: `Admin ${r.email} already exists; left unchanged.`,
    'password-updated': `Admin ${r.email}: password updated from ADMIN_PASSWORD.` }[r.status]);
} finally { await pool.end(); }
