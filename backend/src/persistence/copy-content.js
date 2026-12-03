import { migrate } from './migrate.js';

// Instructional content only, in foreign-key order. ai_generation_logs rows tied to an
// attempt are feedback logs about a student and stay behind; exercise-generation logs
// (attempt_id IS NULL) carry the provenance of AI exercises and travel with them.
export const CONTENT_TABLES = Object.freeze([
  { table: 'exercises', where: 'TRUE' },
  { table: 'test_sets', where: 'TRUE' },
  { table: 'reserved_test_items', where: 'TRUE' },
  { table: 'cta_instruments', where: 'TRUE' },
  { table: 'ai_generation_logs', where: 'attempt_id IS NULL' },
]);
// The target must hold none of these. Copying into a populated catalog would either
// collide on keys or silently mix two content histories, and any student row means
// the database is already in use.
const GUARD_TABLES = Object.freeze(['students', ...CONTENT_TABLES.map(t => t.table)]);

// Row count plus an order-independent digest of every column, so source and target can
// be compared exactly (to_jsonb keeps full timestamp precision and sorts keys).
const snapshotSql = ({ table, where }) => `SELECT count(*)::int AS rows,
  coalesce(md5(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY to_jsonb(t)::text)), '') AS digest
  FROM ${table} t WHERE ${where}`;

async function ledger(client) {
  if (!(await client.query("SELECT to_regclass('schema_migrations') AS t")).rows[0].t) return null;
  return (await client.query('SELECT name, checksum FROM schema_migrations ORDER BY name')).rows;
}
const ledgerKey = rows => JSON.stringify((rows ?? []).map(row => row.name));

async function occupiedTables(client) {
  const occupied = [];
  for (const table of GUARD_TABLES) {
    if (!(await client.query('SELECT to_regclass($1) AS t', [table])).rows[0].t) continue;
    const { rows } = (await client.query(`SELECT count(*)::int AS rows FROM ${table}`)).rows[0];
    if (rows) occupied.push({ table, rows });
  }
  return occupied;
}

// Call outside a transaction: the cluster identifier can be permission-restricted on
// managed hosts, and a failed query would abort an open transaction. Then it is null
// and the remaining fields decide.
async function identity(client) {
  const base = (await client.query(`SELECT current_database() AS db, inet_server_addr()::text AS addr,
    inet_server_port() AS port, (SELECT setting FROM pg_settings WHERE name = 'data_directory') AS dir`)).rows[0];
  const cluster = await client.query('SELECT system_identifier::text AS id FROM pg_control_system()').then(r => r.rows[0].id, () => null);
  return { ...base, cluster };
}
const sameDatabase = (s, t) => ['db', 'addr', 'port', 'dir', 'cluster'].every(k => s[k] === t[k]);

const refuseIfOccupied = occupied => {
  if (occupied.length) {
    throw new Error(`Target already holds ${occupied.map(o => `${o.table} (${o.rows})`).join(', ')}; refusing to copy.`);
  }
};

// Copies content from source to an empty target. Dry run by default: reads the source
// in a READ ONLY snapshot, checks the target, changes nothing. With write: migrates the
// target, then copies every content table in ONE transaction, verifies each table's
// count and digest against the source snapshot, and commits only if all match.
export async function copyContent({ sourcePool, targetPool, write = false }) {
  const source = await sourcePool.connect();
  let target = null, targetInTransaction = false;
  try {
    target = await targetPool.connect();
    if (sameDatabase(await identity(source), await identity(target))) {
      throw new Error('Source and target are the same database; refusing to copy.');
    }
    // Digests compare to_jsonb text, which prints timestamps in the session time zone; a local
    // server (e.g. Asia/Shanghai) and a hosted one (UTC) would differ for the same instant.
    await source.query("SET TIME ZONE 'UTC'");
    await source.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const sourceLedger = await ledger(source);
    if (!sourceLedger) throw new Error('Source has no schema_migrations; is it migrated?');
    const plan = [];
    for (const spec of CONTENT_TABLES) plan.push({ ...spec, ...(await source.query(snapshotSql(spec))).rows[0] });

    refuseIfOccupied(await occupiedTables(target));
    if (!write) {
      const targetLedger = await ledger(target);
      return { mode: 'dry-run', plan, sourceMigrations: sourceLedger.length,
        targetMigrations: targetLedger?.length ?? 0,
        pendingOnTarget: sourceLedger.filter(m => !targetLedger?.some(x => x.name === m.name)).map(m => m.name) };
    }

    target.release(); target = null;
    await migrate(targetPool);
    target = await targetPool.connect();
    await target.query("SET TIME ZONE 'UTC'");
    await target.query('BEGIN');
    targetInTransaction = true;
    await target.query(`LOCK TABLE ${GUARD_TABLES.join(', ')} IN EXCLUSIVE MODE`);
    // Same migrations by name: each side's runner has already verified its own checksums, which
    // can differ only by line endings between a Windows checkout and the deployed copy.
    if (ledgerKey(await ledger(target)) !== ledgerKey(sourceLedger)) {
      throw new Error('Source and target migration ledgers differ after migrating; refusing to copy. Migrate the source from this same commit first.');
    }
    refuseIfOccupied(await occupiedTables(target));

    for (const entry of plan) {
      const { data } = (await source.query(`SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text AS data
        FROM ${entry.table} t WHERE ${entry.where}`)).rows[0];
      await target.query(`INSERT INTO ${entry.table} SELECT * FROM jsonb_populate_recordset(NULL::${entry.table}, $1::jsonb)`, [data]);
      const copied = (await target.query(snapshotSql({ table: entry.table, where: 'TRUE' }))).rows[0];
      if (copied.rows !== entry.rows || copied.digest !== entry.digest) {
        throw new Error(`${entry.table}: copied ${copied.rows} rows, expected ${entry.rows}, or contents differ; rolled back.`);
      }
      entry.copied = copied.rows;
    }
    await target.query('COMMIT');
    targetInTransaction = false;
    return { mode: 'write', plan, sourceMigrations: sourceLedger.length, targetMigrations: sourceLedger.length, pendingOnTarget: [] };
  } catch (error) {
    if (targetInTransaction) await target.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await source.query('ROLLBACK').catch(() => {});
    source.release();
    target?.release();
  }
}
