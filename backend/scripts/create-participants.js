// Pre-creates the participant accounts (author decision 2026-11-25: students do not register).
//   npm run participants:create [-- --count 35 --start 1 --prefix Student --domain gmail.com
//                                   --name Student --site-url https://... --out DIR --dry-run]
// Defaults: Student1@gmail.com .. Student35@gmail.com, display name "Student", participant codes
// Student1 .. Student35. Password: PARTICIPANT_PASSWORD from backend/.env (never printed).
// Skips emails that already exist. Writes backend/private/participants-<date>.csv (email,
// participant code) and backend/private/slips-<date>.html (10 slips per A4 page, with the
// password); backend/private/ is gitignored. The site URL defaults to the first CORS_ORIGINS entry.
import { fileURLToPath } from 'node:url';
import { createPool } from '../src/persistence/pool.js';
import { runParticipantsCommand } from '../src/persistence/participants.js';

const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}.`);
const pool = createPool();
try {
  await runParticipantsCommand({ pool, args: process.argv.slice(2), outDir: fileURLToPath(new URL('../private/', import.meta.url)) });
} finally { await pool.end(); }
