import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import bcryptjs from 'bcryptjs';
import { createApp } from '../../src/app.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createAdminRepository } from '../../src/persistence/admin-repository.js';
import { adminDashboard } from '../../src/analysis/admin-dashboard.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { migrate } from '../../src/persistence/migrate.js';
import { loadQuickSignIn } from '../../src/config/quick-sign-in.js';
import { hashPassword, verifyPassword } from '../../src/security/passwords.js';

let db, pool, repositories, tokens; const servers = [];
async function start(quickSignIn) {
  const server = createApp({ ...repositories, authenticate: tokens.authenticate, quickSignIn,
    authService: createAuthService({ students: repositories.students, tokens }) }).listen(0, '127.0.0.1');
  servers.push(server); await once(server, 'listening');
  return (path, { method = 'GET', token } = {}) => fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} });
}
before(async () => {
  db = new PGlite();
  let tail = Promise.resolve();   // one connection: transactions take turns
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { let release; const turn = tail; tail = new Promise(r => { release = r; }); await turn; return { query: pool.query, release }; } };
  await migrate(pool);
  await pool.query("INSERT INTO students (id, participant_code) VALUES ('32000000-0000-4000-8000-000000000001', 'Student35')");
  repositories = createRepositories(pool);
  tokens = createJwtAuth({ secret: 'quick-sign-in-test-secret-with-more-than-32-bytes', currentVersion: id => repositories.students.tokenVersion(id) });
});
after(async () => { for (const s of servers) await new Promise(r => s.close(r)); await db?.close(); });

test('off by default: no route, and the status does not offer it', async () => {
  assert.equal(loadQuickSignIn({}), false);
  assert.throws(() => loadQuickSignIn({ QUICK_SIGN_IN: 'yes' }));
  const request = await start(false);
  assert.equal((await request('/auth/quick', { method: 'POST' })).status, 401);
  assert.deepEqual(await (await request('/auth/registration')).json(), { open: true });
});

test('on: each click is a new account numbered 1, 2, 3 ..., usable at once, shown by number to the admin, and limited', async () => {
  const request = await start(true);
  assert.deepEqual(await (await request('/auth/registration')).json(), { open: true, quickSignIn: true });
  const entered = await Promise.all(Array.from({ length: 60 }, async () => (await request('/auth/quick', { method: 'POST' })).json()));
  assert.deepEqual(entered.map(e => Number(e.participantCode)).sort((a, b) => a - b), Array.from({ length: 60 }, (_, i) => i + 1));
  const dashboard = await request('/dashboard', { token: entered[0].accessToken });
  assert.equal(dashboard.status, 200);
  assert.equal((await dashboard.json()).nextAction.action, 'take-pretest');
  assert.equal((await request('/auth/quick', { method: 'POST' })).status, 429);
  // Password sign-up keeps its own, stricter budget.
  const signUp = await request('/auth/register', { method: 'POST' });
  assert.match(signUp.headers.get('ratelimit-policy'), /"registration-ip"; q=15;/);
  const data = await createAdminRepository(pool, { pseudonymKey: 'k'.repeat(40) }).dashboardData();
  const codes = adminDashboard(data).participants.map(p => p.code);
  assert.deepEqual(codes.filter(c => /^\d+$/.test(c)), Array.from({ length: 60 }, (_, i) => String(i + 1)));
});

test('native bcrypt accepts existing bcryptjs hashes and the reverse', async () => {
  const password = 'pässword-¬p∧q-1234';
  const old = await bcryptjs.hash(password, 12);
  assert.equal(await verifyPassword(password, old), true);
  assert.equal(await verifyPassword(`${password}x`, old), false);
  assert.equal(await bcryptjs.compare(password, await hashPassword(password)), true);
});
