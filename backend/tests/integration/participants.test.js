import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { createResearchConsentService } from '../../src/application/services/research-consent.service.js';
import { prepareResearchConsentDocument } from '../../src/config/research-consent.js';
import { loadSelfRegistration } from '../../src/config/self-registration.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { migrate } from '../../src/persistence/migrate.js';
import { verifyPassword } from '../../src/security/passwords.js';
import { participantList, runParticipantsCommand, slipsHtml, SLIP_INSTRUCTION, PARTICIPANT_DEFAULTS } from '../../src/persistence/participants.js';
import { researchConsentFixture } from '../fixtures/research-consent.js';

// Pre-created participant accounts (author decision 2026-11-25) and STUDENT_SELF_REGISTRATION.
const PASSWORD = 'fixture-participant-pass-1';   // test fixture only, not the study password
let db, pool, dir;
const env = { PARTICIPANT_PASSWORD: PASSWORD, CORS_ORIGINS: 'https://logic-lab.example.test,http://localhost:5173' };
const args = ['--count', '3'];
const NOW = new Date(2026, 10, 25, 9, 0, 0);

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  dir = mkdtempSync(join(tmpdir(), 'participants-'));
});
after(async () => { if (db) await db.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

// Captures every line the command logs and anything written to the console meanwhile.
async function run(extraArgs = [], extraEnv = {}) {
  const lines = [], original = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(original)) console[k] = (...a) => lines.push(a.join(' '));
  const write = process.stdout.write; process.stdout.write = (chunk, ...rest) => { lines.push(String(chunk)); return write.call(process.stdout, chunk, ...rest); };
  try {
    const result = await runParticipantsCommand({ pool, args: [...args, ...extraArgs], env: { ...env, ...extraEnv }, outDir: dir, log: l => lines.push(l), now: NOW });
    return { result, lines };
  } finally { Object.assign(console, original); process.stdout.write = write; }
}

test('defaults: 35 accounts Student1@gmail.com .. Student35@gmail.com, display name Student', () => {
  const list = participantList(PARTICIPANT_DEFAULTS);
  assert.equal(list.length, 35);
  assert.deepEqual([list[0], list[34]], [{ code: 'Student1', email: 'Student1@gmail.com' }, { code: 'Student35', email: 'Student35@gmail.com' }]);
  assert.equal(PARTICIPANT_DEFAULTS.name, 'Student');
});

test('creation is idempotent, the password is hashed with bcrypt and never logged', async () => {
  const dry = await run(['--dry-run']);
  assert.deepEqual([dry.result.wouldCreate, dry.result.created], [3, 0]);
  assert.equal(Number((await pool.query('SELECT count(*) FROM students')).rows[0].count), 0, 'a dry run writes nothing');

  const first = await run();
  assert.deepEqual([first.result.created, first.result.existing], [3, 0]);
  const rows = (await pool.query('SELECT email, password_hash, full_name FROM students ORDER BY email')).rows;
  assert.deepEqual(rows.map(r => [r.email, r.full_name]), [['student1@gmail.com', 'Student'], ['student2@gmail.com', 'Student'], ['student3@gmail.com', 'Student']]);
  for (const r of rows) {
    assert.match(r.password_hash, /^\$2[aby]\$12\$/, 'bcrypt, cost 12');
    assert.notEqual(r.password_hash, PASSWORD);
    assert.equal(await verifyPassword(PASSWORD, r.password_hash), true);
  }
  assert.equal(new Set(rows.map(r => r.password_hash)).size, 3, 'salted per account');
  assert.deepEqual((await pool.query('SELECT participant_code FROM students ORDER BY email')).rows.map(r => r.participant_code), ['Student1', 'Student2', 'Student3'], 'codes stored for the admin dashboard');

  const second = await run();
  assert.deepEqual([second.result.created, second.result.existing], [0, 3], 'existing emails are skipped');
  assert.equal(Number((await pool.query('SELECT count(*) FROM students')).rows[0].count), 3);

  for (const { lines } of [dry, first, second]) {
    assert.ok(lines.length > 0);
    for (const line of lines) assert.equal(line.includes(PASSWORD), false, `logged: ${line}`);
  }
  // The CSV has email and participant code only; the slips (gitignored) carry the password.
  const csv = readFileSync(join(dir, 'participants-2026-11-25.csv'), 'utf8');
  assert.equal(csv, 'email,participantCode\nStudent1@gmail.com,Student1\nStudent2@gmail.com,Student2\nStudent3@gmail.com,Student3\n');
  const slips = readFileSync(join(dir, 'slips-2026-11-25.html'), 'utf8');
  assert.ok(slips.includes('https://logic-lab.example.test'), 'site URL from the first CORS origin');
  assert.ok(slips.includes(PASSWORD) && slips.includes('Student3@gmail.com') && slips.includes(SLIP_INSTRUCTION));
});

test('an existing account with another password is left unchanged and gets no slip', async () => {
  await pool.query("INSERT INTO students (id, email, password_hash) VALUES (gen_random_uuid(), 'student4@gmail.com', $1)", ['$2a$12$' + 'x'.repeat(53)]);
  const { result } = await run(['--count', '4', '--site-url', 'https://study.example.test']);
  assert.deepEqual([result.created, result.existing, result.existingOtherPassword], [0, 3, ['Student4@gmail.com']]);
  assert.equal(readFileSync(join(dir, 'participants-2026-11-25.csv'), 'utf8').includes('Student4'), false);
  assert.equal((await pool.query("SELECT password_hash FROM students WHERE email = 'student4@gmail.com'")).rows[0].password_hash, '$2a$12$' + 'x'.repeat(53));
});

test('a missing or too-short PARTICIPANT_PASSWORD is refused without echoing it', async () => {
  await assert.rejects(run([], { PARTICIPANT_PASSWORD: '' }), /Set PARTICIPANT_PASSWORD/);
  await assert.rejects(run([], { PARTICIPANT_PASSWORD: 'short-pw' }), error => !error.message.includes('short-pw') && /12-72/.test(error.message));
});

test('slips: 10 per A4 page, with the site URL, email, password and the instruction line; text is escaped', () => {
  const rows = participantList({ count: 23, start: 1, prefix: 'Student', domain: 'gmail.com' });
  const out = slipsHtml(rows, { password: 'p<w>&"x', siteUrl: 'https://site.example.test', date: '2026-11-25' });
  assert.equal((out.match(/class="page"/g) ?? []).length, 3);
  assert.equal((out.match(/class="slip"/g) ?? []).length, 23);
  assert.match(out, /@page \{ size: A4/);
  assert.ok(out.includes('p&lt;w&gt;&amp;&quot;x') && !out.includes('p<w>'));
  assert.ok(out.includes('Sign in, tick the consent box, then start the pre-test. Use Student__ (your number) as your Respondent code in the questionnaire.'));
});

test('STUDENT_SELF_REGISTRATION: default true; only true or false', () => {
  assert.equal(loadSelfRegistration({}), true);
  assert.equal(loadSelfRegistration({ STUDENT_SELF_REGISTRATION: 'false' }), false);
  assert.equal(loadSelfRegistration({ STUDENT_SELF_REGISTRATION: 'true' }), true);
  assert.throws(() => loadSelfRegistration({ STUDENT_SELF_REGISTRATION: 'off' }), /true or false/);
});

test('registration off: sign-up is refused, participants still sign in, and consent gates the pre-test', async () => {
  const repositories = createRepositories(pool);
  const tokens = createJwtAuth({ secret: 'participants-integration-only-secret-over-32-bytes' });
  const document = prepareResearchConsentDocument(researchConsentFixture());
  const items = [{ exerciseId: '00000000-0000-4000-8000-000000000001', formula: '¬p', variableAssignment: { p: true }, version: 'fixture' }];
  await pool.query("INSERT INTO test_sets (id, kind, items) VALUES ('pretest-fixture', 'pretest', $1)", [JSON.stringify(items)]);
  const servers = [];
  async function serve(selfRegistration) {
    const server = createApp({ ...repositories, selfRegistration, authenticate: tokens.authenticate,
      researchConsentService: createResearchConsentService({ researchConsents: repositories.researchConsents, config: { required: true, document } }),
      authService: createAuthService({ students: repositories.students, tokens }) }).listen(0, '127.0.0.1');
    servers.push(server); await once(server, 'listening');
    return async (path, { body, token, method = body ? 'POST' : 'GET' } = {}) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, { method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json() };
    };
  }
  try {
    const closed = await serve(false);
    assert.deepEqual((await closed('/auth/registration')).body, { open: false });
    const before = Number((await pool.query('SELECT count(*) FROM students')).rows[0].count);
    const refused = await closed('/auth/register', { body: { email: 'someone@example.test', password: 'a-long-enough-password' } });
    assert.equal(refused.status, 403);
    assert.deepEqual(refused.body.error, { code: 'REGISTRATION_CLOSED', message: 'Use the account on your slip.' });
    assert.equal(Number((await pool.query('SELECT count(*) FROM students')).rows[0].count), before, 'nothing created');

    // A pre-created participant signs in (any letter case) but cannot reach the pre-test before consenting.
    const login = await closed('/auth/login', { body: { email: 'Student1@gmail.com', password: PASSWORD } });
    assert.equal(login.status, 200);
    const token = login.body.accessToken;
    assert.equal((await closed('/research/consent', { token })).body.accepted, false);
    for (const [path, body] of [['/tests/sets'], ['/tests/sessions', { testSetId: 'pretest-fixture' }]]) {
      const blocked = await closed(path, { token, body });
      assert.equal(blocked.status, 403, path);
      assert.equal(blocked.body.error.code, 'RESEARCH_CONSENT_REQUIRED');
    }
    assert.equal(Number((await pool.query('SELECT count(*) FROM test_sessions')).rows[0].count), 0);
    const accepted = await closed('/research/consent', { token, body: { researchConsent: true, privacyAcknowledged: true, version: document.version, documentHash: document.hash } });
    assert.ok([200, 201].includes(accepted.status), JSON.stringify(accepted.body));
    assert.equal((await closed('/tests/sessions', { token, body: { testSetId: 'pretest-fixture' } })).status, 200, 'the pre-test opens after consent');

    const open = await serve(true);
    assert.deepEqual((await open('/auth/registration')).body, { open: true });
    assert.equal((await open('/auth/register', { body: { email: 'someone@example.test', password: 'a-long-enough-password' } })).status, 201);
  } finally { for (const s of servers) s.close(); }
});
