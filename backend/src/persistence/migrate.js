import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const sha256 = text => createHash('sha256').update(text).digest('hex');
// Line endings (2026-11-30): a Windows checkout can hold a migration with CRLF (or mixed) line
// endings while the deployed copy from Git has LF, so the same SQL hashes differently. An applied
// migration is accepted when its recorded checksum matches the file as read, its LF form or its
// CRLF form; any other difference is still refused. New ledger rows record the LF form.
export function migrationChecksums(text) {
  const lf = text.replace(/\r\n/g, '\n');
  return { recorded: sha256(lf), accepted: new Set([sha256(text), sha256(lf), sha256(lf.replace(/\n/g, '\r\n'))]) };
}

export async function migrate(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(8231742)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const directory = new URL('../../database/migrations/', import.meta.url);
    for (const name of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
      const original = await readFile(new URL(name, directory), 'utf8');
      const { recorded: checksum, accepted } = migrationChecksums(original);
      const { rows } = await client.query('SELECT checksum FROM schema_migrations WHERE name = $1', [name]);
      if (rows.length) {
        if (!accepted.has(rows[0].checksum)) throw new Error(`Applied migration changed: ${name}`);
        continue;
      }
      // Runner owns the encompassing transaction (including ledger writes).
      const sql = original.replace(/^BEGIN;\s*$/gm, '').replace(/^COMMIT;\s*$/gm, '');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
