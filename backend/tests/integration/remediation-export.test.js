import { analyzeStudy } from '../../src/analysis/study-analysis.js';
import { test, before, after } from 'node:test';
import { submitPretestFor } from '../fixtures/pretest.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createApp } from '../../src/app.js';
import { storeTemplateExercises } from '../../src/persistence/store-template-exercises.js';
import { collectRemediationExport } from '../../src/analysis/remediation-export.js';

let db, pool, server, base, cx;
const consented = randomUUID(), notConsented = randomUUID();
const answer = (student, finalValue) => fetch(`${base}/api/v1/exercises/${cx}/attempts`, { method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-student': student },
  body: JSON.stringify({ response: { finalValue, intermediateValues: [{ operationPath: '/left', value: 'true' }] } }) });

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  for (const id of [consented, notConsented]) await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1,$2,$3)',
    [id, `${id.slice(0, 8)}@example.test`, '$2a$12$' + 'x'.repeat(53)]);
  await storeTemplateExercises(pool, { connectiveType: 'implication', difficulty: 2, dryRun: false });
  cx = (await pool.query(`SELECT id FROM exercises WHERE version='template-v1:imp-2e' AND variable_assignment=$1::jsonb`,
    [JSON.stringify({ p: false, q: true })])).rows[0].id;   // (p→q)→p with p=F, q=T: a counterexample at the root
  server = createApp({ ...createRepositories(pool), feedbackProvider: {},
    authenticate: (req, _res, next) => { req.auth = { studentId: req.headers['x-student'] }; next(); } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  // Practice opens after the pre-test. The consented student's pretest: 1 of 2 correct.
  await pool.query('INSERT INTO test_sets VALUES ($1,$2,$3,DEFAULT)', ['export-pre', 'pretest',
    JSON.stringify([{ exerciseId: cx, version: 'v', formula: '(p→q)→p', variableAssignment: { p: false, q: true } }])]);
  const session = randomUUID();
  await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1,$2,'export-pre','pretest',$3,now())`,
    [session, consented, JSON.stringify([{ exerciseId: cx }])]);
  for (const [position, isCorrect] of [[0, true], [1, false]]) await pool.query('INSERT INTO test_responses VALUES ($1,$2,$3,$4,$5,$6)',
    [session, position, cx, JSON.stringify({}), JSON.stringify({ isCorrect }), 'rules-v1']);
  await submitPretestFor(pool, notConsented);
  // Both students: wrong, wrong, right, wrong (episode opens), then three right (resolves).
  for (const student of [consented, notConsented]) {
    for (const value of ['true', 'true', 'false', 'true', 'false', 'false', 'false']) assert.equal((await answer(student, value)).status, 201);
  }
  await pool.query('INSERT INTO research_acknowledgments (id, student_id, document_version, document_hash, document_snapshot, research_consent, privacy_acknowledged) VALUES ($1,$2,$3,$4,$5,true,true)',
    [randomUUID(), consented, 'v1', 'a'.repeat(64), JSON.stringify({ title: 'fixture' })]);
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (db) await db.close();
});

test('only consenting students are exported, with measured episodes and test scores', async () => {
  const data = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123' });
  assert.equal(data.summary.studentCount, 1);
  assert.match(data.summary.cohort, /research consent/);
  const [student] = data.students;
  assert.deepEqual({ attempts: student.practiceAttempts, opened: student.episodesOpened, resolved: student.episodesResolved,
    pre: [student.pretestCorrect, student.pretestTotal], post: [student.posttestCorrect, student.posttestTotal] },
  { attempts: 7, opened: 1, resolved: 1, pre: [1, 2], post: [null, null] });
  const [episode] = data.episodes;
  assert.deepEqual({ v: episode.violationIdentifier, status: episode.status, opened: episode.openedAtAttempt, toResolve: episode.attemptsToResolve,
    before: [episode.evidenceBefore, episode.violatedBefore], after: [episode.evidenceAfterOpen, episode.violatedAfterOpen] },
  { v: 'IMP_COUNTEREXAMPLE_ACCEPTED', status: 'resolved', opened: 4, toResolve: 3, before: [4, 3], after: [3, 0] });
  assert.equal(data.summary.byMisconception[0].resolutionRate, 1);
  assert.ok(data.summary.caveats.some(c => /retrospectively/.test(c)));
  // Practice and the pre-test happened seconds apart: one session, no post-test yet.
  assert.deepEqual({ sessions: student.sessions, practiceSessions: student.practiceSessions, oneSession: student.testsInOneSession },
    { sessions: 1, practiceSessions: 1, oneSession: null });
  assert.ok(student.sessionMinutes >= 0 && student.sessionMinutes < 1);
  assert.deepEqual(data.summary.sessions, { gapMinutes: 20, studentsWithOneSession: 1, medianSessions: 1,
    medianSessionMinutes: student.sessionMinutes, studentsWithBothTests: 0, studentsWithTestsInOneSession: 0 });
  assert.ok(data.summary.caveats.some(c => /more than 20 minutes starts a new session/.test(c)));
});

test('the export contains no student IDs, emails, formulas, or answers, and pseudonyms follow the key', async () => {
  const first = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123' });
  const again = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123' });
  const other = await collectRemediationExport(pool, { pseudonymKey: 'a-different-key-4567' });
  assert.equal(first.students[0].pseudonym, again.students[0].pseudonym);
  assert.notEqual(first.students[0].pseudonym, other.students[0].pseudonym);
  const text = JSON.stringify(first);
  for (const forbidden of [consented, notConsented, '@example.test', '(p→q)→p', 'correctValue', 'variableAssignment', 'formula']) {
    assert.equal(text.includes(forbidden), false, forbidden);
  }
});

test('testing mode includes everyone and says so; the export never writes', async () => {
  const statements = [];
  const recording = { async connect() { const c = await pool.connect();
    return { query(sql, params) { statements.push(sql); return c.query(sql, params); }, release() {} }; } };
  const data = await collectRemediationExport(recording, { includeAllStudents: true });
  assert.equal(data.summary.studentCount, 2);
  assert.match(data.summary.cohort, /NOT FOR RESEARCH USE/);
  assert.match(data.summary.pseudonyms, /not linkable/);
  assert.match(statements[0], /READ ONLY/);
  assert.ok(!statements.some(sql => /\b(INSERT|UPDATE|DELETE|LOCK)\b/i.test(sql)));
  assert.equal(statements.at(-1), 'ROLLBACK');
});

test('without the consent table the export refuses unless testing mode is explicit', async () => {
  const noTable = { async connect() { const c = await pool.connect(); return { release() {},
    query(sql, params) { return /to_regclass\('research_acknowledgments'\)/.test(sql) ? { rows: [{ ok: false }] } : c.query(sql, params); } }; } };
  await assert.rejects(collectRemediationExport(noTable), /migration 009/);
  assert.equal((await collectRemediationExport(noTable, { includeAllStudents: true })).summary.studentCount, 2);
});

test('a pre-test more than 20 minutes before practice is a separate session, and no timestamp is exported', async () => {
  const shift = interval => pool.query(`UPDATE test_sessions SET started_at = started_at + $2::interval,
    submitted_at = submitted_at + $2::interval WHERE student_id = $1`, [consented, interval]);
  await shift('-3 hours');
  try {
    const data = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123' });
    const [student] = data.students;
    assert.deepEqual({ sessions: student.sessions, practiceSessions: student.practiceSessions }, { sessions: 2, practiceSessions: 1 });
    assert.equal(data.summary.sessions.studentsWithOneSession, 0);
    assert.ok(!/d{4}-d{2}-d{2}T/.test(JSON.stringify(data.students)), 'no ISO timestamps in student rows');
  } finally { await shift('3 hours'); }
});

test('Chapter 4 inputs: item results, CTA answers (ordered choice), violation counts and the test-account flag', async () => {
  const post = randomUUID(), attempt = randomUUID();
  await pool.query('INSERT INTO test_sets VALUES ($1,$2,$3,DEFAULT)', ['export-post', 'posttest',
    JSON.stringify([{ exerciseId: cx, version: 'v', formula: '(p→q)→p', variableAssignment: { p: false, q: true } }])]);
  await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1,$2,'export-post','posttest',$3,now())`,
    [post, consented, JSON.stringify([{ exerciseId: cx }])]);
  await pool.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status, format, content)
    VALUES ('cta-oc', $1, 'r', '{}', 'author review', 'author-reviewed', 'ordered-choice', '{}')`, [JSON.stringify([1, 2, 3].map(t => ({ taskType: t, prompt: 'x' })))]);
  await pool.query(`INSERT INTO cta_choice_attempts (id, student_id, posttest_session_id, instrument_id, instrument_review_status, option_orders, submitted_at, raw_total)
    VALUES ($1,$2,$3,'cta-oc','author-reviewed','{}',now(),30)`, [attempt, consented, post]);
  for (let i = 0; i < 12; i++) await pool.query(`INSERT INTO cta_choice_answers (attempt_id, question_index, question_id, task_type, criterion, option_id, level, displayed_position, seconds)
    VALUES ($1,$2,$3,$4,'logicalAccuracy',$5,$6,$7,$8)`, [attempt, i, `q${i}`, Math.floor(i / 4) + 1, `o${i}`, (i % 4) + 1, ((i + 1) % 4) + 1, i === 0 ? null : 12.5]);
  const { rows: [{ email }] } = await pool.query('SELECT email FROM students WHERE id = $1', [consented]);
  const data = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123', testAccounts: [email.toUpperCase(), 'not-an-account@x.test'] });
  const [student] = data.students;
  assert.equal(student.testAccount, true);
  assert.deepEqual(data.summary.testAccounts, { listed: 2, matched: 1, emailPrefix: 'e2e-test-', byEmailPrefix: 0 });
  assert.equal(student.distinctExercises, 1);
  assert.deepEqual(data.testItems.map(i => [i.kind, i.testSetId, i.position, i.connective, i.isCorrect]),
    // The post-test session here has no recorded answers, so it contributes no item rows.
    [['pretest', 'export-pre', 1, 'implication', true], ['pretest', 'export-pre', 2, 'implication', false]]);
  // cta_responses: participant code, task, question id, option id chosen, level, displayed position, seconds.
  assert.equal(data.ctaResponses.length, 12);
  assert.deepEqual(Object.keys(data.ctaResponses[0]).sort(), ['attempt', 'criterion', 'displayedPosition', 'instrumentId', 'level', 'optionId', 'pseudonym', 'questionId', 'reviewStatus', 'seconds', 'task']);
  assert.deepEqual(data.ctaResponses.slice(0, 2).map(r => [r.task, r.questionId, r.optionId, r.level, r.displayedPosition, r.seconds]),
    [[1, 'q0', 'o0', 1, 2, null], [1, 'q1', 'o1', 2, 3, 12.5]]);
  assert.equal(data.ctaResponses[0].pseudonym, student.pseudonym);
  assert.match(data.ctaResponses[0].attempt, /^C-[0-9a-f]{12}$/);
  assert.equal(data.cta, undefined, 'no rater export');
  assert.deepEqual(data.violations.map(v => [v.violationIdentifier, v.connective]), [['IMP_COUNTEREXAMPLE_ACCEPTED', 'implication']]);
  assert.ok(data.violations[0].count >= 3);
  const text = JSON.stringify(data);
  for (const leaked of [attempt, post, consented, email]) assert.equal(text.includes(leaked), false, leaked);
});

test('accounts with an "e2e-test-" email are always test accounts, besides the test-accounts list', async () => {
  const spec = randomUUID();
  await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1,$2,$3)', [spec, 'e2e-test-phase3-x@example.test', '$2a$12$' + 'x'.repeat(53)]);
  await pool.query('INSERT INTO research_acknowledgments (id, student_id, document_version, document_hash, document_snapshot, research_consent, privacy_acknowledged) VALUES ($1,$2,$3,$4,$5,true,true)',
    [randomUUID(), spec, 'v1', 'b'.repeat(64), JSON.stringify({ title: 'fixture' })]);
  try {
    const data = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123', testAccounts: [`${consented.slice(0, 8)}@example.test`] });
    assert.deepEqual(data.students.map(s => s.testAccount).sort(), [true, true]);
    assert.deepEqual(data.summary.testAccounts, { listed: 1, matched: 1, emailPrefix: 'e2e-test-', byEmailPrefix: 1 });
    const unlisted = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123' });
    const flagged = unlisted.students.filter(s => s.testAccount);
    assert.equal(flagged.length, 1, 'the prefixed account is flagged without any list');
    assert.ok(!JSON.stringify(unlisted.students).includes('e2e-test-phase3'), 'the email itself never leaves');
    // The analysis drops it: one participant analysed, one test account excluded.
    const { sample } = analyzeStudy({ students: unlisted.students, testItems: unlisted.testItems, ctaResponses: [], violations: [], episodes: [] });
    assert.deepEqual([sample.accountsInExport, sample.testAccountsExcluded, sample.analysed], [2, 1, 1]);
  } finally {
    await pool.query('DELETE FROM research_acknowledgments WHERE student_id = $1', [spec]);
    await pool.query('DELETE FROM students WHERE id = $1', [spec]);
  }
});

test('timing rows, answer-pattern flags and item step counts are exported; answers, emails and IDs never are', async () => {
  const student = randomUUID(), session = randomUUID();
  await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1,$2,$3)', [student, 'timed-one@example.test', '$2a$12$' + 'x'.repeat(53)]);
  await pool.query('INSERT INTO research_acknowledgments (id, student_id, document_version, document_hash, document_snapshot, research_consent, privacy_acknowledged) VALUES ($1,$2,$3,$4,$5,true,true)',
    [randomUUID(), student, 'v1', 'c'.repeat(64), JSON.stringify({ title: 'fixture' })]);
  await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1,$2,'export-pre','pretest',$3,now())`,
    [session, student, JSON.stringify([{ exerciseId: cx }])]);
  for (const position of [0, 1, 2]) {
    await pool.query('INSERT INTO test_responses VALUES ($1,$2,$3,$4,$5,$6)', [session, position, cx,
      JSON.stringify({ finalValue: 'true', intermediateValues: [] }), JSON.stringify({ isCorrect: position === 0 }), 'rules-v1']);
    await pool.query(`INSERT INTO test_response_timings (session_id, position, active_ms, first_answer_ms, answer_changes, timing_version)
      VALUES ($1,$2,$3,$4,$5,'test-timing-v1')`, [session, position, 1000 * (position + 1), 500, position]);
  }
  try {
    const data = await collectRemediationExport(pool, { pseudonymKey: 'a-stable-test-key-123' });
    assert.equal(data.summary.pilotAccounts, undefined, 'no pilot group');
    assert.ok(data.students.every(s => !('pilotAccount' in s)));
    const p = data.testFlags.find(t => t.allSame)?.pseudonym;
    assert.ok(p, 'the all-same test is flagged');
    assert.deepEqual(data.timings.filter(t => t.pseudonym === p).map(t => [t.kind, t.testSetId, t.position, t.activeMs, t.firstAnswerMs, t.answerChanges]),
      [['pretest', 'export-pre', 1, 1000, 500, 0], ['pretest', 'export-pre', 2, 2000, 500, 1], ['pretest', 'export-pre', 3, 3000, 500, 2]]);
    assert.deepEqual(data.testFlags.filter(t => t.pseudonym === p), [{ pseudonym: p, kind: 'pretest', testSetId: 'export-pre', items: 3, allSame: true, alternating: false }]);
    // (p→q)→p has two operations: one intermediate step, so a 4 s RTE threshold.
    assert.ok(data.testItems.filter(t => t.pseudonym === p).every(t => t.steps === 1));
    // Its difficulty level (2: two variables) is exported for the per-level results (v4: Level 2 /15, Level 3 /5).
    assert.ok(data.testItems.filter(t => t.pseudonym === p).every(t => t.level === 2));
    const text = JSON.stringify({ students: data.students, timings: data.timings, testFlags: data.testFlags, testItems: data.testItems });
    for (const leaked of [student, session, 'timed-one@example.test', 'finalValue']) assert.equal(text.toLowerCase().includes(leaked.toLowerCase()), false, leaked);
  } finally {
    await pool.query('DELETE FROM test_response_timings WHERE session_id = $1', [session]);
    await pool.query('DELETE FROM test_responses WHERE session_id = $1', [session]);
    await pool.query('DELETE FROM test_sessions WHERE id = $1', [session]);
    await pool.query('DELETE FROM research_acknowledgments WHERE student_id = $1', [student]);
    await pool.query('DELETE FROM students WHERE id = $1', [student]);
  }
});
