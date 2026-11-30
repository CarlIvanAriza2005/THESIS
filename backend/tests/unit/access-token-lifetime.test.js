import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createJwtAuth } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';

// Sign-in tokens have no expiry (author decision 2026-11-26).
const secret = 'a-test-secret-that-is-at-least-32-bytes-long';
const authenticate = (tokens, token) => new Promise(resolve => {
  const req = { headers: { authorization: `Bearer ${token}` } };
  tokens.authenticate(req, {}, error => resolve({ error, req }));
});

test('issued tokens carry no expiry and authenticate', async () => {
  const tokens = createJwtAuth({ secret });
  const token = tokens.issue('00000000-0000-4000-8000-000000000001');
  const claims = jwt.decode(token);
  assert.equal(claims.exp, undefined);
  assert.ok(Number.isInteger(claims.iat));
  const { error, req } = await authenticate(tokens, token);
  assert.equal(error, undefined);
  assert.equal(req.auth.studentId, '00000000-0000-4000-8000-000000000001');
});

test('older tokens that carry an expiry are still refused once it has passed', async () => {
  const tokens = createJwtAuth({ secret });
  const options = { algorithm: 'HS256', subject: '00000000-0000-4000-8000-000000000001', issuer: 'logic-remediation', audience: 'logic-students' };
  assert.equal((await authenticate(tokens, jwt.sign({}, secret, { ...options, expiresIn: '15m' }))).error, undefined);
  const expired = await authenticate(tokens, jwt.sign({}, secret, { ...options, expiresIn: -1 }));
  assert.equal(expired.error?.status, 401);
});

test('the login response has no expiresIn and its token authenticates', async () => {
  const byEmail = new Map();
  const students = { async create(s) { byEmail.set(s.email, s); }, async findByEmail(email) { return byEmail.get(email) ?? null; } };
  const tokens = createJwtAuth({ secret });
  const auth = createAuthService({ students, tokens });
  const email = 'no-expiry@example.test', password = 'a-long-enough-password';
  await auth.register({ email, password });
  const login = await auth.login({ email, password });
  assert.deepEqual(Object.keys(login).sort(), ['accessToken', 'tokenType']);
  assert.equal(jwt.decode(login.accessToken).exp, undefined);
  const { error, req } = await authenticate(tokens, login.accessToken);
  assert.equal(error, undefined);
  assert.equal(typeof req.auth.studentId, 'string');
});
