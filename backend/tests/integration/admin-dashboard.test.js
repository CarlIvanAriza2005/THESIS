import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { createAuthService } from '../../src/application/services/auth.service.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { migrate } from '../../src/persistence/migrate.js';
import { createAdmin } from '../../src/persistence/admin-accounts.js';
import { createAdminRepository } from '../../src/persistence/admin-repository.js';
import { collectRemediationExport, toCsv } from '../../src/analysis/remediation-export.js';
import { CTA_CRITERIA } from '../../src/domain/cta/rubric.js';

// Read-only admin dashboard (author decision 2026-11-25): access control, exclusions, read-only,
// and the same figures as scripts/analyze-study.js on the same data.
const KEY = 'admin-dashboard-test-pseudonym-key';
const ADMIN_PASSWORD = 'fixture-admin-password-1';   // test fixture only
let db, pool, server, base, tokens, dir;
const ids = { s1: randomUUID(), s2: randomUUID(), s3: randomUUID(), s4: randomUUID(), t1: randomUUID() };
let adminId;
const token = id => tokens.issue(id);

async function call(path, { id, body, method = body ? 'POST' : 'GET' } = {}) {
  const r = await fetch(`${base}/api/v1${path}`, { method, headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: `Bearer ${token(id)}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const answers = (session, finals) => ({ answers: session.exercises.map((e, i) => ({ exerciseId: e.exerciseId,
  response: { finalValue: finals[i], intermediateValues: e.intermediateSteps.map(s => ({ operationPath: s.operationPath, value: 'true' })) } })) });

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  dir = mkdtempSync(join(tmpdir(), 'admin-dashboard-'));
  // Accounts: four participants (codes), one browser-spec test account, one admin.
  for (const [k, id] of Object.entries(ids)) {
    await pool.query('INSERT INTO students (id, email, password_hash, participant_code) VALUES ($1,$2,$3,$4)', [id,
      k === 't1' ? 'e2e-test-admin-fixture@example.test' : `${k}@example.test`, '$2a$12$' + 'x'.repeat(53), k === 't1' ? null : `Student${k.slice(1)}`]);
  }
  adminId = (await pool.query("SELECT id FROM students WHERE email = $1",
    [(await createAdmin(pool, { email: 'Admin@Example.test', password: ADMIN_PASSWORD })).email])).rows[0].id;
  for (const id of [ids.s1, ids.s2, ids.s3, ids.t1]) await pool.query(`INSERT INTO research_acknowledgments (id, student_id, document_version, document_hash,
    document_snapshot, research_consent, privacy_acknowledged) VALUES ($1,$2,'consent-fixture',$3,'{"title":"fixture"}',true,true)`, [randomUUID(), id, 'a'.repeat(64)]);
  // Tests: three items each; practice: one exercise.
  const ex = async (formula, assignment, correct, connective) => { const id = randomUUID();
    await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
      VALUES ($1,'admin-fixture',$2,$3,$4,$5,1)`, [id, formula, JSON.stringify(assignment), correct, connective]); return { exerciseId: id, version: 'admin-fixture', formula, variableAssignment: assignment }; };
  const pre = [await ex('¬p', { p: true }, false, 'negation'), await ex('p ∧ q', { p: true, q: false }, false, 'conjunction'), await ex('p ∨ q', { p: false, q: false }, false, 'disjunction')];
  const post = [await ex('¬p', { p: false }, true, 'negation'), await ex('p ∧ q', { p: true, q: true }, true, 'conjunction'), await ex('p ∨ q', { p: true, q: false }, true, 'disjunction')];
  const practice = await ex('¬q', { q: true }, false, 'negation');
  await pool.query("INSERT INTO test_sets (id, kind, items) VALUES ('pretest-x','pretest',$1), ('posttest-x','posttest',$2)", [JSON.stringify(pre), JSON.stringify(post)]);
  await pool.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status, format, content)
    VALUES ('cta-x', $1, 'r', '{}', 'author review', 'author-reviewed', 'ordered-choice', '{}')`, [JSON.stringify([1, 2, 3].map(t => ({ taskType: t, prompt: 'x' })))]);

  const repositories = createRepositories(pool);
  tokens = createJwtAuth({ secret: 'admin-dashboard-integration-only-secret-over-32-bytes' });
  server = createApp({ ...repositories, authenticate: tokens.authenticate, feedbackProvider: {},
    authService: createAuthService({ students: repositories.students, tokens }), admin: createAdminRepository(pool, { pseudonymKey: KEY }) }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;

  // Each participant: pre-test, practice, post-test; then a CTA for two of them.
  const plan = { s1: [['false', 'false', 'false'], ['true', 'true', 'true'], 'false'], s2: [['true', 'true', 'true'], ['true', 'false', 'true'], 'true'],
    s3: [['false', 'true', 'true'], ['false', 'false', 'false'], 'true'], t1: [['false', 'false', 'false'], ['true', 'true', 'true'], 'false'] };
  const postSession = {};
  for (const [k, [preAnswers, postAnswers, practiceAnswer]] of Object.entries(plan)) {
    const id = ids[k];
    const p = (await call('/tests/sessions', { id, body: { testSetId: 'pretest-x' } })).body;
    assert.equal((await call(`/tests/sessions/${p.sessionId}/submit`, { id, body: answers(p, preAnswers) })).status, 200);
    for (let i = 0; i < 2; i++) assert.equal((await call(`/exercises/${practice.exerciseId}/attempts`, { id, body: { response: { finalValue: practiceAnswer, intermediateValues: [] } } })).status, 201);
    const q = (await call('/tests/sessions', { id, body: { testSetId: 'posttest-x' } })).body;
    assert.equal((await call(`/tests/sessions/${q.sessionId}/submit`, { id, body: answers(q, postAnswers) })).status, 200);
    postSession[k] = q.sessionId;
  }
  for (const [k, level] of [['s1', () => 4], ['s2', i => (i % 4) + 1], ['t1', () => 1]]) {
    const attempt = randomUUID();
    await pool.query(`INSERT INTO cta_choice_attempts (id, student_id, posttest_session_id, instrument_id, instrument_review_status, option_orders, submitted_at, raw_total)
      VALUES ($1,$2,$3,'cta-x','author-reviewed','{}',now(),12)`, [attempt, ids[k], postSession[k]]);
    for (let i = 0; i < 12; i++) await pool.query(`INSERT INTO cta_choice_answers (attempt_id, question_index, question_id, task_type, criterion, option_id, level, displayed_position, seconds)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,20)`, [attempt, i, `t${Math.floor(i / 4) + 1}-q${i % 4}`, Math.floor(i / 4) + 1, CTA_CRITERIA[i % 4], `o${i}`, level(i), (i % 4) + 1]);
  }
  await pool.query(`INSERT INTO student_connective_progress (student_id, connective_type, current_difficulty, mastery_status) VALUES
    ($1,'negation',1,'mastered'), ($1,'conjunction',1,'mastered'), ($2,'disjunction',1,'mastered')
    ON CONFLICT (student_id, connective_type) DO UPDATE SET mastery_status = EXCLUDED.mastery_status`, [ids.s1, ids.t1]);
});
after(async () => { if (server) await new Promise(r => server.close(r)); if (db) await db.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

const ADMIN_GETS = ['/admin/participants', '/admin/misconceptions', '/admin/mastery', '/admin/cta', '/admin/students/Student1'];

test('access: logged out 401, students 403 on every admin route, admins 200; admins get 403 on student routes', async () => {
  for (const path of ADMIN_GETS) {
    assert.equal((await call(path)).status, 401, `${path} logged out`);
    const student = await call(path, { id: ids.s1 });
    assert.deepEqual([student.status, student.body.error.code], [403, 'FORBIDDEN'], `${path} student`);
    assert.equal((await call(path, { id: adminId })).status, 200, `${path} admin`);
  }
  assert.deepEqual((await call('/session', { id: adminId })).body, { role: 'admin' });
  assert.deepEqual((await call('/session', { id: ids.s1 })).body, { role: 'student' });
  assert.equal((await call('/session')).status, 401);
  for (const path of ['/tests/sets', '/exercises', '/progress', '/dashboard', '/research/consent']) {
    const r = await call(path, { id: adminId });
    assert.deepEqual([r.status, r.body.error.code], [403, 'ADMIN_ACCOUNT'], path);
  }
});

test('admin:create is idempotent, hashes the password, refuses student emails, and never stores it in plain text', async () => {
  assert.equal((await createAdmin(pool, { email: 'admin@example.test', password: ADMIN_PASSWORD })).status, 'exists');
  const row = (await pool.query("SELECT password_hash FROM students WHERE email = 'admin@example.test'")).rows[0];
  assert.match(row.password_hash, /^\$2[aby]\$12\$/);
  assert.equal(Number((await pool.query('SELECT count(*) FROM admin_accounts')).rows[0].count), 1);
  await assert.rejects(createAdmin(pool, { email: 's1@example.test', password: ADMIN_PASSWORD }), /student account/);
  await assert.rejects(createAdmin(pool, { email: 'x@example.test', password: 'short' }), e => !e.message.includes('short') && /12-72/.test(e.message));
});

test('exclusions: admin and test accounts are in no list and no statistic; codes only, no emails', async () => {
  const { body } = await call('/admin/participants', { id: adminId });
  assert.deepEqual(body.participants.map(p => p.code), ['Student1', 'Student2', 'Student3', 'Student4']);
  assert.equal(body.excluded.testAccounts, 1);
  const s4 = body.participants.find(p => p.code === 'Student4');
  assert.deepEqual([s4.consent, s4.pretestSubmitted, s4.practiceAttempts, s4.posttestSubmitted, s4.ctaSubmitted, s4.pre], [false, false, 0, false, false, null]);
  const s1 = body.participants.find(p => p.code === 'Student1');
  assert.deepEqual([s1.consent, s1.pretestSubmitted, s1.practiceAttempts, s1.posttestSubmitted, s1.ctaSubmitted, s1.pre, s1.post, s1.gain], [true, true, 2, true, true, 100, 100, 0]);
  const text = JSON.stringify(await Promise.all(ADMIN_GETS.map(p => call(p, { id: adminId }))));
  for (const leaked of ['@example.test', 'e2e-test-', adminId, ids.s1, ids.t1]) assert.equal(text.includes(leaked), false, leaked);
  const cta = (await call('/admin/cta', { id: adminId })).body.cta;
  assert.equal(cta.n, 2, 'the test account\'s CTA is not counted');
  const mastery = (await call('/admin/mastery', { id: adminId })).body.mastery;
  assert.deepEqual(Object.fromEntries(mastery.perConnective.map(m => [m.connective, m.mastered])), { negation: 1, conjunction: 1, disjunction: 0, implication: 0, biconditional: 0 });
  assert.equal(mastery.participants, 4);
  assert.equal((await call('/admin/students/e2e-test', { id: adminId })).status, 404);
});

test('misconceptions by phase and the student detail', async () => {
  const m = (await call('/admin/misconceptions', { id: adminId })).body.misconceptions;
  assert.deepEqual(Object.keys(m), ['pretest', 'practice', 'posttest']);
  // Pre-test: S2 answered all true (¬p with p true; p∧q with q false; p∨q both false): three mistakes; S3 two.
  assert.ok(m.pretest.total >= 3);
  assert.ok(m.pretest.top.every(t => t.title && t.frequency > 0));
  assert.ok(m.practice.top.some(t => t.violationIdentifier === 'NEG_TRUE_NOT_INVERTED' && t.title === 'Negating a true statement'));
  assert.equal(m.pretest.perConnective.length, 5);
  const detail = (await call('/admin/students/Student2', { id: adminId })).body;
  assert.equal(detail.participant.code, 'Student2');
  assert.deepEqual(detail.perConnective.find(c => c.connective === 'negation'), { connective: 'negation', attempts: 2, correct: 0, mastered: false });
  assert.ok(detail.mistakes.practice.some(x => x.violationIdentifier === 'NEG_TRUE_NOT_INVERTED' && x.count === 2));
  assert.ok(detail.mistakes.pretest.length > 0);
  assert.equal((await call('/admin/students/Nobody9', { id: adminId })).status, 404);
});

test('read-only: no admin route changes any table; other methods answer 405', async () => {
  const tables = (await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1")).rows.map(r => r.table_name);
  const snapshot = async () => Object.fromEntries(await Promise.all(tables.map(async t => [t,
    (await pool.query(`SELECT count(*)::int AS n, coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') AS d FROM ${t} x`)).rows[0]])));
  const beforeRead = await snapshot();
  for (const path of ADMIN_GETS) assert.equal((await call(path, { id: adminId })).status, 200);
  for (const path of ADMIN_GETS) for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const r = await call(path, { id: adminId, method, body: method === 'DELETE' ? undefined : { anything: 1 } });
    assert.deepEqual([r.status, r.body.error.code], [405, 'METHOD_NOT_ALLOWED'], `${method} ${path}`);
  }
  assert.deepEqual(await snapshot(), beforeRead);
});

test('the dashboard shows the same pre/post/gain and CTA figures as scripts/analyze-study.js on the same data', async () => {
  // The research export of the same database (same pseudonym key), written as CSV, analysed by the script.
  const data = await collectRemediationExport(pool, { pseudonymKey: KEY });
  for (const [file, rows] of Object.entries({ 'students.csv': data.students, 'test-items.csv': data.testItems, 'cta_responses.csv': data.ctaResponses,
    'violations.csv': data.violations, 'episodes.csv': data.episodes, 'timings.csv': data.timings, 'test-flags.csv': data.testFlags,
    'test-violations.csv': data.testViolations, 'mastery.csv': data.mastery })) writeFileSync(join(dir, file), toCsv(rows));
  const out = join(dir, 'out');
  execFileSync(process.execPath, [fileURLToPath(new URL('../../scripts/analyze-study.js', import.meta.url)), '--export', dir, '--out', out], { stdio: 'pipe' });
  const { results } = JSON.parse(readFileSync(join(out, 'chapter4-results.json'), 'utf8'));

  const participants = (await call('/admin/participants', { id: adminId })).body.participants;
  const scored = participants.filter(p => results.scores.some(s => s.pseudonym === p.pseudonym));
  assert.equal(scored.length, 3);
  for (const p of scored) {
    const s = results.scores.find(x => x.pseudonym === p.pseudonym);
    assert.deepEqual([p.pre, p.post, p.gain], [s.pre, s.post, s.gain], p.code);
  }
  const s2 = scored.find(p => p.code === 'Student2');
  assert.equal(s2.pre, 0);
  assert.ok(Math.abs(s2.post - 200 / 3) < 1e-9, 'Student2: 2 of 3 on the post-test');
  const cta = (await call('/admin/cta', { id: adminId })).body.cta;
  assert.deepEqual({ n: cta.n, raw: cta.raw, percentage: cta.percentage, bands: cta.bands, perQuestion: cta.perQuestion },
    { n: results.cta.n, raw: results.cta.raw, percentage: results.cta.percentage, bands: results.cta.bands, perQuestion: results.cta.perQuestion });
  assert.equal(cta.raw.mean, (48 + 30) / 2);
  assert.ok(cta.perQuestion[0].meanLevel <= cta.perQuestion.at(-1).meanLevel, 'hardest first');
  const mastery = (await call('/admin/mastery', { id: adminId })).body.mastery;
  assert.deepEqual(mastery.perConnective, results.mastery.perConnective);
  // Summary page (2026-11-29): the headline figures of the same report; real data, so no sample flag.
  const summary = await call('/admin/summary', { id: adminId });
  assert.equal(summary.status, 200);
  assert.equal(summary.body.sample, undefined);
  const sm = summary.body.summary;
  assert.equal(sm.completeDatasets, results.sample.completeDatasets);
  assert.deepEqual([sm.prePost.pre, sm.prePost.post, sm.prePost.gain, sm.prePost.test], [results.prePost.pre.mean, results.prePost.post.mean, results.prePost.gain.mean, results.prePost.test]);
  assert.equal(sm.cta.mean, results.cta.percentage.mean);
  assert.equal(sm.flagged, results.effort.flagged.length);
  assert.deepEqual(sm.perConnective.map(c => c.pre), results.perConnective.map(c => c.pre?.mean ?? null));
  // The dashboard lists every non-admin, non-test account (Student4 has not consented and has no data);
  // the research export holds consented students only. Same counts for the same students.
  assert.equal(mastery.participants, results.mastery.participants + 1);
});
