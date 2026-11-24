import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../../src/app.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { createCTARepository } from '../../src/persistence/cta-repository.js';
import { createJwtAuth } from '../../src/security/jwt.js';
import { migrate } from '../../src/persistence/migrate.js';
import { publishOrderedChoice } from '../../src/persistence/cta-ordered-publication.js';
import { questionsInOrder } from '../../src/domain/cta/ordered-choice.js';
import { summarizeCTA } from '../../src/domain/cta/rubric.js';

const content = JSON.parse(readFileSync(new URL('../../../docs/cta-ordered-choice-v2.json', import.meta.url), 'utf8'));
const questions = questionsInOrder(content);
const [alice, bob, carol] = [randomUUID(), randomUUID(), randomUUID()];
const sessions = {};
let db, pool, server, base, tokens, randomSeed = 11;
const seeded = () => { randomSeed = (randomSeed * 16807) % 2147483647; return (randomSeed - 1) / 2147483646; };
async function call(who, method, path, body) {
  const r = await fetch(`${base}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${tokens.issue(who)}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}
const levelOf = id => questions.flatMap(q => q.options).find(o => o.id === id).level;

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); }, async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  await pool.query("INSERT INTO test_sets (id, kind, items) VALUES ('pre-x','pretest','[{\"exerciseId\":\"x\"}]'), ('post-x','posttest','[{\"exerciseId\":\"x\"}]')");
  for (const id of [alice, bob, carol]) {
    await pool.query('INSERT INTO students (id) VALUES ($1)', [id]);
    sessions[id] = { pre: randomUUID(), post: randomUUID() };
    await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1,$2,'pre-x','pretest','[{}]',now())`, [sessions[id].pre, id]);
  }
  // Alice and Bob submitted the post-test; Carol's is still open.
  for (const id of [alice, bob]) await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1,$2,'post-x','posttest','[{}]',now())`, [sessions[id].post, id]);
  await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items) VALUES ($1,$2,'post-x','posttest','[{}]')`, [sessions[carol].post, carol]);
  // The current open-response instrument, to be retired by v2.
  await pool.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status)
    VALUES ('cta-adviser-v1', $1, 'r', '{}', 'adviser review', 'adviser-approved')`, [JSON.stringify([1, 2, 3].map(t => ({ taskType: t, prompt: 'x' })))]);
  tokens = createJwtAuth({ secret: 'cta-ordered-choice-secret-with-more-than-32-bytes' });
  const repos = createRepositories(pool);
  server = createApp({ ...repos, ctaRepository: createCTARepository(pool, { random: seeded }), authenticate: tokens.authenticate, feedbackProvider: {} }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise(r => server.close(r)); if (db) await db.close(); });

test('publishing v2: dry run writes nothing; write stores the full content as author-reviewed and retires v1', async () => {
  const count = async () => Number((await pool.query('SELECT count(*) FROM cta_instruments')).rows[0].count);
  const plan = await publishOrderedChoice(pool, content, { reviewReference: 'Reviewed by the author on 2026-11-25; adviser review pending.' });
  assert.deepEqual([plan.mode, plan.questions, plan.options, plan.retires], ['dry-run', 12, 48, ['cta-adviser-v1']]);
  assert.equal(await count(), 1);
  assert.equal((await call(alice, 'GET', `/cta/student/${sessions[alice].post}`)).body.status, 'content-pending', 'v1 is open-response: not offered');
  await publishOrderedChoice(pool, content, { write: true, reviewReference: 'Reviewed by the author on 2026-11-25; adviser review pending.' });
  const rows = (await pool.query('SELECT id, format, review_status, retired_at, content FROM cta_instruments ORDER BY id')).rows;
  assert.deepEqual(rows.map(r => [r.id, r.format, r.review_status, r.retired_at !== null]),
    [['cta-adviser-v1', 'open-response', 'adviser-approved', true], ['cta-ordered-choice-v2', 'ordered-choice', 'author-reviewed', false]]);
  assert.deepEqual(rows[1].content, content, 'stored exactly, with levelRationale, notes and reference');
  await assert.rejects(publishOrderedChoice(pool, content, { write: true, reviewReference: 'x' }), /already exists/);
});

test('no CTA before a submitted post-test; another student\'s post-test is not found', async () => {
  for (const id of [sessions[alice].pre, sessions[carol].post]) {
    const who = id === sessions[alice].pre ? alice : carol;
    const v = await call(who, 'GET', `/cta/student/${id}`);
    // A submitted pre-test is not a post-test; an open post-test is caught by the active-test guard first.
    assert.equal(v.status, 409); assert.ok(['POSTTEST_REQUIRED', 'TEST_ACTIVE'].includes(v.body.error.code), v.body.error.code);
    assert.equal((await call(who, 'POST', '/cta/attempts', { posttestSessionId: id })).status, 409);
  }
  assert.equal((await call(bob, 'GET', `/cta/student/${sessions[alice].post}`)).status, 404);
});

test('starting stores a shuffled option order per student; the view hides levels, criteria and rationale', async () => {
  assert.equal((await call(alice, 'GET', `/cta/student/${sessions[alice].post}`)).body.status, 'not-started');
  const a = await call(alice, 'POST', '/cta/attempts', { posttestSessionId: sessions[alice].post });
  const b = await call(bob, 'POST', '/cta/attempts', { posttestSessionId: sessions[bob].post });
  assert.equal(a.status, 201);
  assert.deepEqual([a.body.status, a.body.answered, a.body.total], ['in-progress', 0, 12]);
  const stored = (await pool.query('SELECT student_id, option_orders FROM cta_choice_attempts')).rows;
  const orderOf = id => stored.find(r => r.student_id === id).option_orders;
  for (const q of a.body.questions) assert.deepEqual(q.options.map(o => o.id), orderOf(alice)[q.id], 'the view shows the stored order');
  assert.notDeepEqual(orderOf(alice), orderOf(bob), 'orders differ between students');
  assert.ok(questions.some(q => orderOf(alice)[q.id].join() !== q.options.map(o => o.id).join()), 'not the authored order');
  assert.equal(a.body.tasks[1].code, 'if (!isWeekend && (hasPermit || isStaff)) {\n  allowEntry = true;\n}');
  const text = JSON.stringify(a.body);
  for (const hidden of ['"level"', 'levelRationale', 'criterion', 'reference', 'notes']) assert.equal(text.includes(hidden), false, hidden);
  // Starting again resumes the same attempt.
  assert.equal((await call(alice, 'POST', '/cta/attempts', { posttestSessionId: sessions[alice].post })).body.attemptId, a.body.attemptId);
});

test('questions are answered in order; answered questions are locked; scoring uses option ids and matches summarizeCTA', async () => {
  const view = (await call(alice, 'GET', `/cta/student/${sessions[alice].post}`)).body, id = view.attemptId;
  const answer = (q, optionId, seconds = 12.34) => call(alice, 'POST', `/cta/attempts/${id}/answers`, { questionId: q.id, optionId, seconds });
  assert.equal((await answer(view.questions[1], view.questions[1].options[0].id)).body.error.code, 'OUT_OF_ORDER');
  assert.equal((await answer(view.questions[0], view.questions[1].options[0].id)).status, 400, 'an option of another question');
  // Alice always picks the option shown in position 1: her score follows the ids, not the position.
  const chosen = {};
  for (const [i, q] of view.questions.entries()) {
    if (i === 11) assert.equal((await call(alice, 'POST', `/cta/attempts/${id}/submit`)).body.error.code, 'CTA_INCOMPLETE');
    chosen[q.id] = q.options[0].id;
    const r = await answer(q, chosen[q.id], i === 3 ? 'fast' : 12.34);
    assert.equal(r.status, 201); assert.equal(r.body.answered, i + 1);
    if (i === 0) {
      const changed = await answer(q, q.options[1].id);
      assert.equal(changed.status, 409); assert.equal(changed.body.error.code, 'ANSWER_LOCKED');
    }
  }
  const stored = (await pool.query('SELECT question_id, option_id, level, displayed_position, seconds FROM cta_choice_answers WHERE attempt_id = $1 ORDER BY question_index', [id])).rows;
  assert.ok(stored.every(r => r.displayed_position === 1 && r.level === levelOf(r.option_id)));
  assert.deepEqual(stored.map(r => r.seconds === null ? null : Number(r.seconds)).slice(2, 5), [12.3, null, 12.3], 'implausible seconds are stored as empty, never rejected');
  const submitted = await call(alice, 'POST', `/cta/attempts/${id}/submit`);
  assert.equal(submitted.status, 200);
  assert.equal((await call(alice, 'POST', `/cta/attempts/${id}/submit`)).body.error.code, 'CTA_SUBMITTED');
  assert.equal((await answer(view.questions[11], chosen['t3-transfer'])).body.error.code, 'CTA_SUBMITTED');
  const ratings = content.tasks.map(t => ({ taskType: t.taskType, scores: Object.fromEntries(t.questions.map(q => [q.criterion, levelOf(chosen[q.id])])) }));
  const expected = summarizeCTA(ratings);
  const row = (await pool.query('SELECT raw_total, task_totals, instrument_review_status FROM cta_choice_attempts WHERE id = $1', [id])).rows[0];
  assert.equal(row.raw_total, expected.total);
  assert.equal(Object.values(row.task_totals).reduce((x, y) => x + y, 0), expected.total);
  assert.equal(row.instrument_review_status, 'author-reviewed');
  assert.equal((await call(alice, 'GET', `/cta/student/${sessions[alice].post}`)).body.status, 'submitted');
});

test('the rater routes are gone and another student cannot use an attempt', async () => {
  for (const [method, path] of [['GET', '/cta/research/submissions'], ['POST', `/cta/research/responses/${randomUUID()}/ratings`], ['POST', '/cta/submissions']]) {
    assert.equal((await call(alice, method, path, method === 'POST' ? {} : undefined)).status, 404, path);
  }
  const bobAttempt = (await pool.query('SELECT id FROM cta_choice_attempts WHERE student_id = $1', [bob])).rows[0].id;
  assert.equal((await call(alice, 'POST', `/cta/attempts/${bobAttempt}/answers`, { questionId: 't1-accuracy', optionId: 't1a-4' })).status, 404);
});
