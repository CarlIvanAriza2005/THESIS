import pg from 'pg';

// DB_POOL_MAX: connections this server may open (default 10). Keep it below the database
// pooler's own limit, with room for a second instance during a deploy.
export function poolOptions(env = process.env) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL must be configured.');
  const max = Number(env.DB_POOL_MAX?.trim() || 10);
  if (!Number.isInteger(max) || max < 1 || max > 100) throw new Error('DB_POOL_MAX must be a whole number from 1 to 100.');
  return { connectionString: env.DATABASE_URL, max,
    // A burst of requests waits its turn (the browser gives up at 15 s) instead of failing at 5 s.
    connectionTimeoutMillis: 14_000,
    // Reopening a connection to a distant database is slow, so idle ones are kept for 5 minutes.
    idleTimeoutMillis: 300_000, keepAlive: true };
}

export function createPool(env = process.env) {
  const pool = new pg.Pool(poolOptions(env));
  // Without a listener, one dropped idle connection would end the whole server process.
  pool.on('error', error => console.error('Idle database connection lost:', error.code ?? error.name));
  return pool;
}
