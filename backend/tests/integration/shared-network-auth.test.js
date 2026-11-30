import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { loadAuthRateLimitPolicy } from '../../src/config/auth-rate-limits.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { migrate } from '../../src/persistence/migrate.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { AUTH_RATE_WINDOW_MS } from '../../src/security/auth-rate-limits.js';

const secret = 'shared-network-test-only-secret-at-least-32-bytes';
const password = 'evaluation-participant-password';
const sharedIp = '198.51.100.40';
const targetEmail = 'targeted-participant@example.test';
// Timing. The work here is CPU-bound (about 100 bcrypt cost-12 operations on one thread), so
// its wall-clock time depends on the machine and on how many test files run in parallel.
// Fixed deadlines made the test flaky, so they are hang guards only. They stay inside the
// limiter's 15-minute window, which the test also asserts, so every count below is exact
// whatever the machine speed.
const BROWSER_DEADLINE_MS = 60_000;              // the frontend's sign-in/registration timeout
const HANG_GUARD_MS = 10 * 60_000;               // per request: fails only if a request hangs
// Opt-in capacity check (for example on the target host): fail if any request in the
// 40-participant burst exceeds this many ms. Unset: the latency is reported, not asserted.
const CAPACITY_DEADLINE_MS = Number(process.env.AUTH_CAPACITY_DEADLINE_MS) || null;

test('evaluation: 40 participants share one IP while account brute force is blocked', { timeout: 14 * 60_000 }, async t => {
  const db = new PGlite();
  let server;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
  });
  const pool = {
    async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; },
  };
  await migrate(pool);
  const repositories = createRepositories(pool);
  const credentialLookups = new Map();
  // Instrument the real repository, retaining actual PostgreSQL reads and bcrypt
  // verification. A blocked request must never reach credential processing.
  const students = {
    ...repositories.students,
    async findByEmail(email) {
      credentialLookups.set(email, (credentialLookups.get(email) ?? 0) + 1);
      return repositories.students.findByEmail(email);
    },
  };
  const tokens = createJwtAuth({ secret });
  const authService = createAuthService({ students, tokens });
  // Fixture setup: the attack target is a real account, independent of the
  // forty participants who register through the HTTP endpoint below.
  await authService.register({ email: targetEmail, password });
  const app = createApp({
    ...repositories,
    authService,
    authenticate: tokens.authenticate,
    trustProxy: 1,
    authRateLimitPolicy: loadAuthRateLimitPolicy({
      AUTH_EVALUATION_STARTS_AT: '2026-10-15T01:00:00Z',
      AUTH_EVALUATION_ENDS_AT: '2026-10-15T03:00:00Z',
    }),
    authRateLimitNow: () => Date.parse('2026-10-15T02:00:00Z'),
  });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function request(path, { body, ip = sharedIp, headers = {}, token } = {}) {
    const started = performance.now();
    const response = await fetch(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      // A hang guard, not a latency assertion (see CAPACITY_DEADLINE_MS).
      signal: AbortSignal.timeout(HANG_GUARD_MS),
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': ip,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json(), headers: response.headers, elapsedMs: performance.now() - started };
  }
  const participants = Array.from({ length: 40 }, (_, i) => ({ email: `participant-${i}@example.test`, password }));
  const firstRequestAt = performance.now();
  let registrations;
  let logins;

  await t.test('40 concurrent registrations and logins succeed with real password hashes and valid JWTs', async () => {
    registrations = await Promise.all(participants.map(body => request('/auth/register', { body })));
    assert.deepEqual(registrations.map(result => result.status), Array(40).fill(201));
    assert.equal(new Set(registrations.map(result => result.body.studentId)).size, 40);
    const { rows } = await pool.query('SELECT password_hash FROM students');
    assert.equal(rows.length, 41);
    for (const row of rows) assert.match(row.password_hash, /^\$2[aby]\$12\$/);

    logins = await Promise.all(participants.map(body => request('/auth/login', { body })));
    assert.deepEqual(logins.map(result => result.status), Array(40).fill(200));
    logins.forEach((result, i) => {
      const claims = jwt.verify(result.body.accessToken, secret, {
        algorithms: ['HS256'], issuer: 'logic-remediation', audience: 'logic-students',
      });
      assert.equal(claims.sub, registrations[i].body.studentId);
      assert.equal(claims.exp, undefined);   // tokens do not expire
      assert.equal(credentialLookups.get(participants[i].email), 1);
    });
    const slowest = Math.ceil(Math.max(...registrations.map(r => r.elapsedMs), ...logins.map(r => r.elapsedMs)));
    t.diagnostic(`Slowest request: registration ${Math.ceil(Math.max(...registrations.map(result => result.elapsedMs)))}ms; login ${Math.ceil(Math.max(...logins.map(result => result.elapsedMs)))}ms; ` +
      `${slowest <= BROWSER_DEADLINE_MS ? 'within' : 'OVER'} the ${BROWSER_DEADLINE_MS / 1000}s browser deadline on this machine (not a Render capacity guarantee).`);
    if (CAPACITY_DEADLINE_MS) assert.ok(slowest <= CAPACITY_DEADLINE_MS, `Slowest request ${slowest}ms exceeds AUTH_CAPACITY_DEADLINE_MS=${CAPACITY_DEADLINE_MS}.`);
  });

  await t.test('20 concurrent wrong-password attempts allow only 10 credential checks despite email case and device rotation', async () => {
    const attacks = Promise.all(Array.from({ length: 20 }, (_, i) => request('/auth/login', {
      body: { email: i % 2 ? targetEmail.toUpperCase() : targetEmail, password: 'incorrect-but-valid-length-password' },
      headers: { 'X-Device-ID': `rotated-device-${i}`, Cookie: `evaluation_session=rotated-session-${i}` },
    })));
    const [responses, legitimate] = await Promise.all([attacks, request('/auth/login', { body: participants[1] })]);
    assert.equal(legitimate.status, 200, 'A different account on the same IP must still log in during the attack.');
    assert.equal(responses.filter(result => result.status === 401).length, 10);
    assert.equal(responses.filter(result => result.status === 429).length, 10);
    assert.equal(credentialLookups.get(targetEmail), 10);
    for (const response of responses) {
      assert.equal(response.body.error.code, response.status === 401 ? 'INVALID_CREDENTIALS' : 'AUTH_RATE_LIMITED');
      if (response.status === 429) {
        assert.ok(Number(response.headers.get('retry-after')) > 0);
        assert.equal(response.headers.get('cache-control'), 'no-store');
      }
    }
  });

  await t.test('rotating source IP cannot evade the targeted account limit', async () => {
    const response = await request('/auth/login', {
      ip: '203.0.113.80',
      body: { email: targetEmail.toUpperCase(), password },
      headers: { 'X-Device-ID': 'another-device', Cookie: 'evaluation_session=another-session' },
    });
    assert.equal(response.status, 429);
    assert.equal(response.body.error.code, 'AUTH_RATE_LIMITED');
    assert.equal(credentialLookups.get(targetEmail), 10);
  });

  await t.test('another participant on the shared IP can still log in and access an authenticated route', async () => {
    const response = await request('/auth/login', { body: participants[0] });
    assert.equal(response.status, 200);
    assert.equal(credentialLookups.get(participants[0].email), 2);
    const progress = await request('/progress', { token: response.body.accessToken });
    assert.equal(progress.status, 200);
    assert.equal(progress.body.connectives.length, 5);
  });

  await t.test('all limiter counts above fell inside one 15-minute rate-limit window', () => {
    // If a very slow machine ever crossed a window boundary, the exact counts would no longer be meaningful.
    assert.ok(performance.now() - firstRequestAt < AUTH_RATE_WINDOW_MS, 'The scenario must complete within one rate-limit window.');
  });
});
