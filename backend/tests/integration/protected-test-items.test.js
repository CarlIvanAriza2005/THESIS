import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { sourceTestItems, protectedTestItems } from '../../src/persistence/protected-test-items.js';

// The C1 protected set (template storage, the practice audits and the content copy use it). Kept
// from the removed AI exercise overlap tests (AI exercise generation removed on 2026-11-25).
let db, pool;
before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);   // fresh database: nothing published or reserved
});
after(async () => { if (db) await db.close(); });

test('the protected set covers all 60 items (v1, v2 and v3) even when nothing is published or reserved', async () => {
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM reserved_test_items')).rows[0].n, 0);
  assert.equal((await protectedTestItems(pool, sourceTestItems())).length, 60);
});

test('a reserved_test_items row that is not in the source files is protected too', async () => {
  await pool.query('INSERT INTO reserved_test_items VALUES ($1, $2, $3)', [JSON.stringify({ type: 'negation', operand: { type: 'variable', name: 'z' } }), JSON.stringify({ z: true }), 'fixture']);
  const items = await protectedTestItems(pool, sourceTestItems());
  assert.equal(items.length, 61);
  assert.ok(items.some(i => i.source === 'reserved_test_items' && i.formula.includes('z')));
});
