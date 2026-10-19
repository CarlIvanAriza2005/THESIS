import { createPool } from '../src/persistence/pool.js';
import { migrate } from '../src/persistence/migrate.js';
const pool = createPool();
try { await migrate(pool); console.log('Migrations applied successfully.'); }
finally { await pool.end(); }
