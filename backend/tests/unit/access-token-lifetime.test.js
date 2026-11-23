import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { accessTokenMinutes, createJwtAuth, DEFAULT_ACCESS_TOKEN_MINUTES } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';

const secret = 'a-test-secret-that-is-at-least-32-bytes-long';

test('ACCESS_TOKEN_MINUTES: unset or blank keeps 15; whole minutes 5-480 accepted; anything else stops startup', () => {
  assert.equal(DEFAULT_ACCESS_TOKEN_MINUTES, 15);
  assert.equal(accessTokenMinutes({}), 15);
  assert.equal(accessTokenMinutes({ ACCESS_TOKEN_MINUTES: '' }), 15);
  assert.equal(accessTokenMinutes({ ACCESS_TOKEN_MINUTES: '   ' }), 15);
  for (const [raw, minutes] of [['5', 5], ['240', 240], ['480', 480], [' 60 ', 60]]) assert.equal(accessTokenMinutes({ ACCESS_TOKEN_MINUTES: raw }), minutes);
  for (const raw of ['4', '481', '0', '-5', '15.5', 'abc', '1e2', '0x10', '240m']) {
    assert.throws(() => accessTokenMinutes({ ACCESS_TOKEN_MINUTES: raw }), /whole number from 5 to 480/, raw);
  }
});

test('the token lifetime follows the configured minutes, and invalid lifetimes are refused', () => {
  for (const minutes of [15, 240]) {
    const tokens = createJwtAuth({ secret, lifetimeMinutes: minutes });
    assert.equal(tokens.lifetimeSeconds, minutes * 60);
    const claims = jwt.decode(tokens.issue('00000000-0000-4000-8000-000000000001'));
    assert.equal(claims.exp - claims.iat, minutes * 60);
  }
  assert.equal(createJwtAuth({ secret }).lifetimeSeconds, 900);   // default unchanged
  for (const bad of [4, 481, 15.5, '240', null]) assert.throws(() => createJwtAuth({ secret, lifetimeMinutes: bad }), /5 to 480/);
});

test("the login response's expiresIn matches the token it returns", async () => {
  const byEmail = new Map();
  const students = { async create(s) { byEmail.set(s.email, s); }, async findByEmail(email) { return byEmail.get(email) ?? null; } };
  for (const minutes of [15, 240]) {
    const tokens = createJwtAuth({ secret, lifetimeMinutes: minutes });
    const auth = createAuthService({ students, tokens });
    const email = `lifetime-${minutes}@example.test`, password = 'a-long-enough-password';
    await auth.register({ email, password });
    const login = await auth.login({ email, password });
    assert.equal(login.expiresIn, minutes * 60);
    const claims = jwt.decode(login.accessToken);
    assert.equal(claims.exp - claims.iat, login.expiresIn);
    // The issued token authenticates.
    const req = { headers: { authorization: `Bearer ${login.accessToken}` } };
    await new Promise((resolve, reject) => tokens.authenticate(req, {}, error => (error ? reject(error) : resolve())));
    assert.equal(typeof req.auth.studentId, 'string');
  }
});
