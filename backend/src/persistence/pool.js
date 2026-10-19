import pg from 'pg';
export function createPool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be configured.');
  return new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
}
