import { test } from 'node:test';
import { submitPretestFor } from '../fixtures/pretest.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { createResearchConsentService } from '../../src/application/services/research-consent.service.js';
import { prepareResearchConsentDocument } from '../../src/config/research-consent.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { migrate } from '../../src/persistence/migrate.js';
import { researchConsentFixture } from '../fixtures/research-consent.js';

test('research consent HTTP enforcement, ownership, persistence and document revisions', async t => {
  const db = new PGlite();
  const pool = {
    async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; },
  };
  const servers = [];
  try {
    await migrate(pool);
    const repositories = createRepositories(pool);
    const tokens = createJwtAuth({ secret: 'research-consent-integration-only-secret-over-32-bytes' });
    const alice = randomUUID(), bob = randomUUID(), exercise = randomUUID();
    for (const id of [alice, bob]) await pool.query('INSERT INTO students(id) VALUES($1)', [id]);
    await submitPretestFor(pool, alice, bob);   // practice opens after the pre-test
    await pool.query(`INSERT INTO exercises(id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level)
      VALUES($1,'test-v1','!p',$2,false,'negation',1)`, [exercise, JSON.stringify({ p: true })]);
    const document = prepareResearchConsentDocument(researchConsentFixture());
    const acceptance = doc => ({ researchConsent: true, privacyAcknowledged: true, version: doc.version, documentHash: doc.hash });
    async function serve(config, extras = {}) {
      const service = createResearchConsentService({ researchConsents: repositories.researchConsents, config });
      const server = createApp({ ...repositories, researchConsentService: service, authenticate: tokens.authenticate,
        authService: createAuthService({ students: repositories.students, tokens }), ...extras }).listen(0, '127.0.0.1');
      servers.push(server);
      await once(server, 'listening');
      return async (path, { body, student = alice, method = body ? 'POST' : 'GET' } = {}) => {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, {
          method,
          headers: { 'Content-Type': 'application/json', ...(student ? { Authorization: `Bearer ${tokens.issue(student)}` } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        return { status: response.status, body: await response.json() };
      };
    }
    const call = await serve({ required: true, document });

    await t.test('existing accounts have no inferred acceptance; status and writes require authentication', async () => {
      assert.equal((await call('/research/consent', { student: null })).status, 401);
      assert.equal((await call('/research/consent', { student: null, body: acceptance(document) })).status, 401);
      const status = await call('/research/consent');
      assert.equal(status.status, 200);
      assert.deepEqual(status.body, { required: true, accepted: false, document, acceptedAt: null });
      assert.equal(Number((await pool.query('SELECT count(*) FROM research_acknowledgments')).rows[0].count), 0);
    });

    await t.test('direct learning/test/CTA requests are blocked before data is written', async () => {
      for (const path of ['/progress', '/exercises', '/tests/sets', '/cta/research/submissions']) {
        const result = await call(path);
        assert.equal(result.status, 403, path);
        assert.equal(result.body.error.code, 'RESEARCH_CONSENT_REQUIRED');
      }
      const attempt = await call(`/exercises/${exercise}/attempts`, { body: { response: { finalValue: 'false', intermediateValues: [] } } });
      assert.equal(attempt.status, 403);
      assert.equal(Number((await pool.query('SELECT count(*) FROM attempts')).rows[0].count), 0);
    });

    await t.test('registration and login remain accessible and new accounts must consent', async () => {
      const credentials = { email: 'new-consent@example.test', password: 'test-password-long-enough' };
      const registered = await call('/auth/register', { student: null, body: credentials });
      assert.equal(registered.status, 201);
      assert.equal((await call('/auth/login', { student: null, body: credentials })).status, 200);
      const status = await call('/research/consent', { student: registered.body.studentId });
      assert.equal(status.body.accepted, false);
      assert.equal((await call('/progress', { student: registered.body.studentId })).status, 403);
    });

    await t.test('only separate literal true flags and current document identifiers are accepted', async () => {
      const valid = acceptance(document);
      for (const body of [{}, { ...valid, researchConsent: false }, { ...valid, privacyAcknowledged: false },
        { ...valid, researchConsent: 'true' }, { ...valid, privacyAcknowledged: 'true' },
        { ...valid, studentId: bob }, { ...valid, acceptedAt: new Date().toISOString() },
        { researchConsent: true, version: document.version, documentHash: document.hash }]) {
        assert.equal((await call('/research/consent', { body })).status, 400);
      }
      for (const body of [{ ...valid, version: 'old' }, { ...valid, documentHash: '0'.repeat(64) }]) {
        const result = await call('/research/consent', { body });
        assert.equal(result.status, 409);
        assert.equal(result.body.error.code, 'CONSENT_DOCUMENT_CHANGED');
      }
      assert.equal(Number((await pool.query('SELECT count(*) FROM research_acknowledgments')).rows[0].count), 0);
    });

    let firstAcceptance;
    await t.test('acceptance saves exact information, separate flags and server time; replay is idempotent', async () => {
      const accepted = await call('/research/consent', { body: acceptance(document) });
      assert.equal(accepted.status, 200);
      firstAcceptance = accepted.body;
      assert.equal(firstAcceptance.accepted, true);
      assert.ok(Number.isFinite(Date.parse(firstAcceptance.acceptedAt)));
      const saved = (await pool.query('SELECT * FROM research_acknowledgments WHERE student_id=$1', [alice])).rows;
      assert.equal(saved.length, 1);
      assert.deepEqual(saved[0].document_snapshot, document);
      assert.equal(saved[0].research_consent, true);
      assert.equal(saved[0].privacy_acknowledged, true);
      assert.equal(saved[0].document_hash, document.hash);
      assert.deepEqual((await call('/research/consent', { body: acceptance(document) })).body, firstAcceptance);
      assert.equal(Number((await pool.query('SELECT count(*) FROM research_acknowledgments')).rows[0].count), 1);
      assert.equal((await call('/progress')).status, 200);
      const submitted = await call(`/exercises/${exercise}/attempts`, { body: { response: { finalValue: 'false', intermediateValues: [] } } });
      assert.equal(submitted.status, 201);
    });

    await t.test('acceptance is owner scoped and survives creating a new server', async () => {
      assert.equal((await call('/research/consent', { student: bob })).body.accepted, false);
      assert.equal((await call('/progress', { student: bob })).status, 403);
      const restarted = await serve({ required: true, document });
      assert.deepEqual((await restarted('/research/consent')).body, firstAcceptance);
    });

    await t.test('changed content invalidates acceptance even if the operator reuses a version', async () => {
      const revised = researchConsentFixture();
      revised.content.researchConsent.procedures += ' Revised fixture.';
      const newDocument = prepareResearchConsentDocument(revised);
      const changed = await serve({ required: true, document: newDocument });
      assert.equal((await changed('/research/consent')).body.accepted, false);
      assert.equal((await changed('/progress')).status, 403);
      assert.equal((await changed('/research/consent', { body: acceptance(document) })).status, 409);
      assert.equal((await changed('/research/consent', { body: acceptance(newDocument) })).status, 200);
      const records = (await pool.query('SELECT document_snapshot FROM research_acknowledgments WHERE student_id=$1', [alice])).rows;
      assert.equal(records.length, 2);
      assert.ok(records.some(row => row.document_snapshot.hash === document.hash));
      assert.ok(records.some(row => row.document_snapshot.hash === newDocument.hash));
    });

    await t.test('active tests do not block consent review and acceptance', async () => {
      const active = await serve({ required: true, document }, { testRepository: { ...repositories.testRepository, async active() { return { id: 'active-fixture' }; } } });
      assert.equal((await active('/research/consent', { student: bob })).status, 200);
      assert.equal((await active('/research/consent', { student: bob, body: acceptance(document) })).status, 200);
      assert.equal((await active('/progress', { student: bob })).body.error.code, 'TEST_ACTIVE');
    });

    await t.test('disabled mode preserves development access and refuses research acceptance', async () => {
      const disabled = await serve({ required: false, document: null });
      assert.deepEqual((await disabled('/research/consent')).body, { required: false, accepted: false, document: null, acceptedAt: null });
      const result = await disabled('/research/consent', { body: acceptance(document) });
      assert.equal(result.status, 409);
      assert.equal(result.body.error.code, 'RESEARCH_CONSENT_UNAVAILABLE');
      assert.equal((await disabled('/progress')).status, 200);
      await migrate(pool);
      assert.equal((await pool.query('SELECT name FROM schema_migrations')).rows.length, 18);   // 001-018
    });
  } finally {
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    await db.close();
  }
});
