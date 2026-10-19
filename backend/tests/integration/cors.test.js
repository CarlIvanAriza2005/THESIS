import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../../src/app.js';
import { createCors } from '../../src/security/cors.js';

test('CORS defaults to common local development origins', () => {
  const calls = [];
  const res = {
    vary() { calls.push('vary'); },
    set(name, value) { calls.push([name, value]); },
    status(code) { calls.push(['status', code]); return this; },
    json(payload) { calls.push(['json', payload]); return this; },
    sendStatus(code) { calls.push(['sendStatus', code]); return this; },
  };

  let nextCalled = false;
  const next = () => { nextCalled = true; };

  createCors()({ headers: { origin: 'http://localhost:5173' } }, res, next);

  assert.equal(nextCalled, true);
  assert.equal(calls.some(([name, value]) => name === 'Access-Control-Allow-Origin' && value === 'http://localhost:5173'), true);
});

test('CORS permits exact frontend origin and preflight before authentication', async () => {
  const app = createApp({ diagnosticOnly: true, corsOrigins: 'https://logic.example' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const preflight = await fetch(`${url}/api/v1/exercises`, { method: 'OPTIONS', headers: {
      Origin: 'https://logic.example', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization',
    } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://logic.example');
    assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
    const denied = await fetch(`${url}/health`, { headers: { Origin: 'https://logic.example.evil.test' } });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    const protectedResponse = await fetch(`${url}/api/v1/exercises`, { headers: { Origin: 'https://logic.example' } });
    assert.equal(protectedResponse.status, 401);
    assert.equal(protectedResponse.headers.get('access-control-allow-origin'), 'https://logic.example');
    assert.equal((await fetch(`${url}/health`)).status, 200);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
