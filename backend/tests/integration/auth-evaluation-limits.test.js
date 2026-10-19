import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../../src/app.js';
import { ApplicationError } from '../../src/application/errors.js';
import { loadAuthRateLimitPolicy, EVALUATION_LOGIN_IP_LIMIT, EVALUATION_REGISTER_IP_LIMIT } from '../../src/config/auth-rate-limits.js';
import { LOGIN_ATTEMPT_LIMIT, REGISTER_ATTEMPT_LIMIT, LOGIN_ACCOUNT_ATTEMPT_LIMIT } from '../../src/security/auth-rate-limits.js';

const policy = loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: '2026-10-15T01:00:00Z', AUTH_EVALUATION_ENDS_AT: '2026-10-15T03:00:00Z' });
async function harness(t, { scheduled = true, time = policy.evaluation.startsAtMs, trustProxy = false } = {}) {
  const calls = { login: 0, register: 0 };
  let currentTime = time;
  const server = createApp({ diagnosticOnly: true, trustProxy,
    authRateLimitPolicy: scheduled ? policy : undefined, authRateLimitNow: () => currentTime,
    authService: {
      async login(body) { calls.login++; if (body.fail) throw new ApplicationError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'); return { accessToken: 'test-only-token' }; },
      async register() { calls.register++; return { studentId: 'test-only-id' }; },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  let serial = 0;
  return {
    calls,
    setTime(value) { currentTime = value; },
    async request(endpoint, { body, raw, forwardedFor } = {}) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/${endpoint}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-ID': `rotated-${++serial}`, Cookie: `device=rotated-${serial}`,
          ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}) },
        body: raw ?? JSON.stringify(body ?? { email: `request-${serial}@example.test`, password: 'valid-test-password' }),
      });
      return { status: response.status, body: await response.json(), retryAfter: response.headers.get('retry-after'), rateLimit: response.headers.get('ratelimit') };
    },
  };
}

test('evaluation retains finite independent IP ceilings despite rotating accounts and device cookies', async t => {
  const { request, calls } = await harness(t);
  for (const [endpoint, limit, status] of [['login', EVALUATION_LOGIN_IP_LIMIT, 200], ['register', EVALUATION_REGISTER_IP_LIMIT, 201]]) {
    const results = await Promise.all(Array.from({ length: limit }, () => request(endpoint)));
    assert.ok(results.every(result => result.status === status));
    const blocked = await request(endpoint);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'AUTH_RATE_LIMITED');
    assert.ok(Number(blocked.retryAfter) > 0);
    assert.equal(calls[endpoint], limit);
  }
});

test('account throttle applies to nonexistent identities outside evaluation and across IPs', async t => {
  const { request, calls } = await harness(t, { scheduled: false, trustProxy: 1 });
  for (let i = 0; i < LOGIN_ACCOUNT_ATTEMPT_LIMIT; i++) {
    assert.equal((await request('login', { body: { email: i % 2 ? 'GHOST@example.test' : 'ghost@example.test', fail: true }, forwardedFor: `198.51.100.${i + 1}` })).status, 401);
  }
  const blocked = await request('login', { body: { email: 'ghost@example.test', fail: true }, forwardedFor: '203.0.113.20' });
  assert.equal(blocked.status, 429);
  assert.match(blocked.rateLimit, /login-account/);
  assert.equal(calls.login, LOGIN_ACCOUNT_ATTEMPT_LIMIT);
});

for (const [endpoint, elevated, baseline, status] of [
  ['login', EVALUATION_LOGIN_IP_LIMIT, LOGIN_ATTEMPT_LIMIT, 200],
  ['register', EVALUATION_REGISTER_IP_LIMIT, REGISTER_ATTEMPT_LIMIT, 201],
]) {
  test(`${endpoint}: schedule starts and expires automatically without replacing counters`, async t => {
    const { request, setTime, calls } = await harness(t, { time: policy.evaluation.startsAtMs - 1 });
    for (let i = 0; i < baseline; i++) assert.equal((await request(endpoint)).status, status);
    assert.equal((await request(endpoint)).status, 429);
    setTime(policy.evaluation.startsAtMs);
    // The rejected request above also consumed one hit; counters carry forward.
    for (let i = baseline + 1; i < elevated; i++) assert.equal((await request(endpoint)).status, status);
    assert.equal((await request(endpoint)).status, 429);
    assert.equal(calls[endpoint], elevated - 1);
    setTime(policy.evaluation.endsAtMs);
    assert.equal((await request(endpoint)).status, 429);
    const afterExpiry = await harness(t, { time: policy.evaluation.endsAtMs });
    for (let i = 0; i < baseline; i++) assert.equal((await afterExpiry.request(endpoint)).status, status);
    assert.equal((await afterExpiry.request(endpoint)).status, 429);
  });

  test(`${endpoint}: malformed JSON still exhausts the evaluation IP ceiling before credential work`, async t => {
    const { request, calls } = await harness(t);
    for (let i = 0; i < elevated; i++) assert.equal((await request(endpoint, { raw: '{' })).status, 400);
    assert.equal((await request(endpoint)).status, 429);
    assert.equal(calls[endpoint], 0);
  });
}
