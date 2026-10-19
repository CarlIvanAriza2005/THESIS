import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createJwtAuth } from '../../src/security/jwt.js';
const tokens = createJwtAuth({ secret: 'test-only-secret-32-bytes-minimum-12345' });
const accessToken = tokens.issue('10000000-0000-4000-8000-000000000001');
const authenticatedFetch = (url, options = {}) => fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${accessToken}` } });
import { createApp } from '../../src/app.js';
import { createInMemoryExerciseReader } from '../../src/application/adapters/in-memory-exercise-reader.js';

const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const fixtures = [
  [1, 'p ∧ ¬q', { p: true, q: true }],
  [2, '¬p', { p: true }],
  [3, 'p ∨ q', { p: false, q: false }],
  [4, 'p -> q', { p: true, q: false }],
  [5, 'p ↔ q', { p: true, q: true }],
  [6, 'p & q', { p: true, q: false }],
  [7, 'p ->', { p: true }], // Invalid stored content, not a student error.
].map(([n, formula, variableAssignment]) => ({ id: id(n), version: 'fixture-v1', formula, variableAssignment }));
const exerciseReader = createInMemoryExerciseReader(fixtures);
let server, base;
before(async () => {
  server = createApp({ exerciseReader, diagnosticOnly: true, authenticate: tokens.authenticate }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

async function post(n, finalValue, intermediateValues = []) {
  const res = await authenticatedFetch(`${base}/api/v1/exercises/${id(n)}/attempts`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response: { finalValue, intermediateValues } }),
  });
  return { res, body: await res.json() };
}

function diagnosticShape(res, body, n) {
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Object.keys(body).sort(), [
    'attemptId', 'exerciseId', 'exerciseVersion', 'responseStatus', 'isCorrect',
    'correctValue', 'ruleVersion', 'violations',
  ].sort());
  assert.match(body.attemptId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(body.exerciseId, id(n));
  assert.equal(body.exerciseVersion, 'fixture-v1');
  assert.equal(body.ruleVersion, 'rules-v1');
  for (const violation of body.violations) {
    assert.deepEqual(Object.keys(violation).sort(), ['evidence', 'violationIdentifier']);
    assert.deepEqual(Object.keys(violation.evidence).sort(), [
      'operationPath', 'subformula', 'variableAssignment', 'operandValues',
      'observedValue', 'expectedValue', 'responseSource',
    ].sort());
  }
}

test('HTTP: fully answered compound formula is correct', async () => {
  const { res, body } = await post(1, 'false', [{ operationPath: '/right', value: 'false' }]);
  diagnosticShape(res, body, 1);
  assert.equal(body.isCorrect, true);
  assert.deepEqual(body.violations, []);
});

test('HTTP: fully observed compound mistake has contract-complete evidence', async () => {
  const { res, body } = await post(1, 'true', [{ operationPath: '/right', value: 'false' }]);
  diagnosticShape(res, body, 1);
  assert.deepEqual(body.violations, [{
    violationIdentifier: 'AND_FALSE_OPERAND_ACCEPTED',
    evidence: {
      operationPath: '/', subformula: '(p ∧ ¬q)', variableAssignment: { p: true, q: true },
      operandValues: [true, false], observedValue: true, expectedValue: false, responseSource: 'finalValue',
    },
  }]);
});

for (const [label, intermediate] of [
  ['null', [{ operationPath: '/right', value: null }]],
  ['omitted', []],
  ['unparseable', [{ operationPath: '/right', value: 'unsure' }]],
]) {
  test(`HTTP: ${label} intermediate leaves wrong compound diagnosis unsupported`, async () => {
    const { res, body } = await post(1, 'true', intermediate);
    diagnosticShape(res, body, 1);
    assert.equal(body.responseStatus, 'evaluated');
    assert.equal(body.isCorrect, false);
    assert.equal(body.correctValue, false);
    assert.deepEqual(body.violations, []);
  });
}

for (const [n, answer, identifier] of [
  [2, 'true', 'NEG_TRUE_NOT_INVERTED'],
  [3, 'true', 'OR_ALL_FALSE_ACCEPTED'],
  [4, 'true', 'IMP_COUNTEREXAMPLE_ACCEPTED'],
  [5, 'false', 'IFF_MATCH_REJECTED'],
  [6, 'true', 'AND_FALSE_OPERAND_ACCEPTED'],
]) {
  test(`HTTP: triggers ${identifier}`, async () => {
    const { res, body } = await post(n, answer);
    diagnosticShape(res, body, n);
    assert.equal(body.isCorrect, false);
    assert.deepEqual(body.violations.map(item => item.violationIdentifier), [identifier]);
  });
}

test('HTTP: propagated error produces only the supported upstream violation', async () => {
  const { res, body } = await post(1, 'true', [{ operationPath: '/right', value: 'true' }]);
  diagnosticShape(res, body, 1);
  assert.deepEqual(body.violations.map(item => item.violationIdentifier), ['NEG_TRUE_NOT_INVERTED']);
});

for (const [value, status] of [[null, 'missing'], ['unsure', 'unparseable']]) {
  test(`HTTP: ${status} final answer is not scored as a misconception`, async () => {
    const { res, body } = await post(1, value, [{ operationPath: '/right', value: 'true' }]);
    diagnosticShape(res, body, 1);
    assert.equal(body.responseStatus, status);
    assert.equal(body.correctValue, null);
    assert.equal(body.isCorrect, null);
    assert.deepEqual(body.violations, []);
  });
}

test('HTTP: malformed shape, booleans, forged diagnostic fields and invalid paths return 400', async () => {
  const bodies = [
    {}, { response: { finalValue: true, intermediateValues: [] } },
    { response: { finalValue: 'true', intermediateValues: [], isCorrect: true } },
    { response: { finalValue: 'true', intermediateValues: [] }, studentId: 'forged' },
    { response: { finalValue: 'true', intermediateValues: [{ operationPath: '/absent', value: null }] } },
  ];
  for (const body of bodies) {
    const res = await authenticatedFetch(`${base}/api/v1/exercises/${id(1)}/attempts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'INVALID_REQUEST');
  }
});

test('HTTP: malformed JSON uses the error envelope', async () => {
  const res = await authenticatedFetch(`${base}/api/v1/exercises/${id(1)}/attempts`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'INVALID_REQUEST');
});

test('HTTP: unknown exercise is 404; broken stored formula is a sanitized 500', async () => {
  assert.equal((await post(999, 'true')).res.status, 404);
  const { res, body } = await post(7, 'true');
  assert.equal(res.status, 500);
  assert.deepEqual(body, { error: { code: 'INTERNAL_ERROR', message: 'Unable to assess the response.' } });
});

test('HTTP: no attempt storage or retrieval link is implied', async () => {
  const first = await post(2, 'false');
  const second = await post(2, 'false');
  assert.notEqual(first.body.attemptId, second.body.attemptId);
  assert.equal(first.res.headers.get('location'), null);
  const res = await authenticatedFetch(`${base}/api/v1/attempts/${first.body.attemptId}/diagnostics`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, 'NOT_FOUND');
  assert.deepEqual(await exerciseReader.findById(id(2)), fixtures[1]);
});

test('HTTP: app without trusted authentication middleware fails closed', async () => {
  const unauthenticated = createApp({ exerciseReader, diagnosticOnly: true }).listen(0, '127.0.0.1');
  await once(unauthenticated, 'listening');
  try {
    const res = await authenticatedFetch(`http://127.0.0.1:${unauthenticated.address().port}/api/v1/exercises/${id(2)}/attempts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ response: { finalValue: 'true', intermediateValues: [] } }),
    });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error.code, 'UNAUTHENTICATED');
  } finally {
    await new Promise(resolve => unauthenticated.close(resolve));
  }
});
