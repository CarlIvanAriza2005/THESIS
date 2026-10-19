import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../../src/app.js';
import { ApplicationError } from '../../src/application/errors.js';
import { LOGIN_ATTEMPT_LIMIT, REGISTER_ATTEMPT_LIMIT } from '../../src/security/auth-rate-limits.js';

test('auth requests under the limit are unchanged; excess requests return clear independent 429s', async t => {
  const calls = { login: 0, register: 0 };
  const app = createApp({ diagnosticOnly: true, authService: {
    async login(body) { calls.login++; if (body.fail) throw new ApplicationError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'); return { accessToken: 'test-token' }; },
    async register() { calls.register++; return { studentId: 'test-student' }; },
  } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = (path, body = {}) => fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  for (let i = 0; i < LOGIN_ATTEMPT_LIMIT; i++) {
    const response = await request('login', { fail: i !== 0 });
    assert.equal(response.status, i === 0 ? 200 : 401);
    assert.ok(response.headers.get('ratelimit'));
    await response.json();
  }
  for (let i = 0; i < 2; i++) {
    const response = await request('login');
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), { error: { code: 'AUTH_RATE_LIMITED', message: 'Too many sign-in attempts. Please wait up to 15 minutes before trying again.' } });
    assert.ok(Number(response.headers.get('retry-after')) > 0);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.equal(calls.login, LOGIN_ATTEMPT_LIMIT);
  // Exhausting login does not consume the independent registration allowance.
  for (let i = 0; i < REGISTER_ATTEMPT_LIMIT; i++) {
    const response = await request('register');
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { studentId: 'test-student' });
  }
  const blocked = await request('register');
  assert.equal(blocked.status, 429);
  assert.match((await blocked.json()).error.message, /registration attempts/);
  assert.equal(calls.register, REGISTER_ATTEMPT_LIMIT);
});

async function limiterHarness(t, trustProxy = false) {
  const calls = { login: 0, register: 0 };
  const app = createApp({ diagnosticOnly: true, trustProxy, authService: {
    async login() { calls.login++; return { accessToken: 'test-token' }; },
    async register() { calls.register++; return { studentId: 'test-student' }; },
  } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { calls, base, request: (endpoint, { body = '{}', forwardedFor } = {}) => fetch(`${base}/api/v1/auth/${endpoint}`, {
    method: 'POST', body, headers: { 'Content-Type': 'application/json', ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}) },
  }) };
}

for (const [endpoint, limit] of [['login', LOGIN_ATTEMPT_LIMIT], ['register', REGISTER_ATTEMPT_LIMIT]]) {
  test(`${endpoint}: malformed JSON consumes quota before credential processing`, async t => {
    const { request, calls } = await limiterHarness(t);
    for (let i = 0; i < limit; i++) {
      const response = await request(endpoint, { body: '{' });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, 'INVALID_REQUEST');
    }
    const response = await request(endpoint);
    assert.equal(response.status, 429);
    assert.equal((await response.json()).error.code, 'AUTH_RATE_LIMITED');
    assert.equal(calls[endpoint], 0);
  });
}

test('health and CORS preflight requests do not consume authentication quotas', async t => {
  const { request, base, calls } = await limiterHarness(t);
  for (let i = 0; i < REGISTER_ATTEMPT_LIMIT + 1; i++) {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    await health.json();
    const preflight = await fetch(`${base}/api/v1/auth/login`, { method: 'OPTIONS', headers: {
      Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST',
    } });
    assert.equal(preflight.status, 204);
  }
  for (let i = 0; i < LOGIN_ATTEMPT_LIMIT; i++) {
    const response = await request('login');
    assert.equal(response.status, 200);
    await response.json();
  }
  assert.equal(calls.login, LOGIN_ATTEMPT_LIMIT);
  assert.equal((await request('login')).status, 429);
});

test('untrusted forwarding headers cannot rotate the direct client quota', async t => {
  const { request, calls } = await limiterHarness(t);
  // A direct request establishes the socket-address key before spoof attempts.
  assert.equal((await request('login')).status, 200);
  for (let i = 1; i < LOGIN_ATTEMPT_LIMIT; i++) {
    assert.equal((await request('login', { forwardedFor: `198.51.100.${i}` })).status, 200);
  }
  assert.equal((await request('login', { forwardedFor: '203.0.113.20' })).status, 429);
  assert.equal(calls.login, LOGIN_ATTEMPT_LIMIT);
});

test('one trusted ingress hop separates clients and ignores prepended spoofed addresses', async t => {
  const { request, calls } = await limiterHarness(t, 1);
  for (let i = 0; i < LOGIN_ATTEMPT_LIMIT; i++) {
    assert.equal((await request('login', { forwardedFor: `203.0.113.${i + 1}, 198.51.100.10` })).status, 200);
  }
  assert.equal((await request('login', { forwardedFor: '203.0.113.200, 198.51.100.10' })).status, 429);
  assert.equal((await request('login', { forwardedFor: '203.0.113.200, 198.51.100.11' })).status, 200);
  assert.equal(calls.login, LOGIN_ATTEMPT_LIMIT + 1);
});
