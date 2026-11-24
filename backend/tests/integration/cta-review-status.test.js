import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createCTARepository } from '../../src/persistence/cta-repository.js';
import { publishCTAInstrument } from '../../src/persistence/cta-publication.js';
import { CTA_CRITERIA } from '../../src/domain/cta/rubric.js';
import { RESEARCH_REVIEW_STATUSES, PILOT_REVIEW_STATUS, isResearchReviewStatus } from '../../src/domain/cta/review-status.js';

let db, pool, cta;
const student = randomUUID(), rater = randomUUID(), post = randomUUID();
const instrument = (id, reviewStatus, extra = {}) => ({ id, reviewStatus, rubricVersion: 'fixture-rubric',
  tasks: [1, 2, 3].map(taskType => ({ taskType, prompt: `TEST FIXTURE ONLY type ${taskType}` })),
  rubricDescriptors: Object.fromEntries(CTA_CRITERIA.map(k => [k, ['d1', 'd2', 'd3', 'd4']])),
  reviewReference: 'test fixture: adviser review record', ...extra });
const statusOf = async id => (await pool.query('SELECT review_status FROM cta_instruments WHERE id = $1', [id])).rows[0]?.review_status;

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  cta = createCTARepository(pool);
  for (const id of [student, rater]) await pool.query('INSERT INTO students (id) VALUES ($1)', [id]);
  await pool.query('INSERT INTO researcher_accounts (account_id) VALUES ($1)', [rater]);
  const items = [{ exerciseId: randomUUID(), formula: '¬p', variableAssignment: { p: true }, version: 'fixture' }];
  for (const kind of ['pretest', 'posttest']) await pool.query('INSERT INTO test_sets (id, kind, items) VALUES ($1, $2, $3)', [kind, kind, JSON.stringify(items)]);
  await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1, $2, 'pretest', 'pretest', $3, now())`,
    [randomUUID(), student, JSON.stringify(items)]);
  await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at) VALUES ($1, $2, 'posttest', 'posttest', $3, now())`,
    [post, student, JSON.stringify(items)]);
});
after(async () => { if (db) await db.close(); });

test('statuses: adviser-approved and expert-approved are research statuses; pending-expert-review is the pilot status', () => {
  assert.deepEqual([...RESEARCH_REVIEW_STATUSES].sort(), ['adviser-approved', 'expert-approved']);
  assert.equal(PILOT_REVIEW_STATUS, 'pending-expert-review');
  assert.equal(isResearchReviewStatus('adviser-approved'), true);
  assert.equal(isResearchReviewStatus('pending-expert-review'), false);
});

test('the database accepts adviser-approved on instruments and submissions and still refuses unknown statuses', async () => {
  for (const table of ['cta_instruments', 'cta_submissions']) {
    const def = (await pool.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%review_status%'`, [table])).rows[0].def;
    for (const s of ['pending-expert-review', 'expert-approved', 'adviser-approved']) assert.match(def, new RegExp(s), `${table}: ${s}`);
  }
  await assert.rejects(pool.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status)
    VALUES ('bad', '[1,2,3]', 'r', '{}', 'x', 'cvi-approved')`), /review_status_check/);
});

test('publishing accepts adviser-approved and expert-approved, stores the status given, and refuses pending content or overwrites', async () => {
  // A dry run checks everything and writes nothing.
  const dry = await publishCTAInstrument(pool, instrument('cta-adviser-v1', 'adviser-approved'), { dryRun: true });
  assert.deepEqual(dry, { id: 'cta-adviser-v1', reviewStatus: 'adviser-approved', reviewReference: 'test fixture: adviser review record',
    rubricVersion: 'fixture-rubric', tasks: 3, dryRun: true });
  assert.equal(await statusOf('cta-adviser-v1'), undefined);
  await assert.rejects(publishCTAInstrument(pool, instrument('cta-p', 'pending-expert-review'), { dryRun: true }), /requires reviewStatus/);
  const published = await publishCTAInstrument(pool, instrument('cta-adviser-v1', 'adviser-approved'));
  assert.deepEqual([published.id, published.reviewStatus, published.dryRun], ['cta-adviser-v1', 'adviser-approved', false]);
  await assert.rejects(publishCTAInstrument(pool, instrument('cta-adviser-v1', 'adviser-approved'), { dryRun: true }), /already exists/);
  assert.equal(await statusOf('cta-adviser-v1'), 'adviser-approved');
  await publishCTAInstrument(pool, instrument('cta-expert-v1', 'expert-approved'));
  assert.equal(await statusOf('cta-expert-v1'), 'expert-approved');
  await assert.rejects(publishCTAInstrument(pool, instrument('cta-pending', 'pending-expert-review')), /adviser-approved.*expert-approved.*pilot setup/);
  await assert.rejects(publishCTAInstrument(pool, instrument('cta-no-status', undefined)), /requires reviewStatus/);
  await assert.rejects(publishCTAInstrument(pool, instrument('cta-no-evidence', 'adviser-approved', { reviewReference: ' ' })), /review reference/);
  await assert.rejects(publishCTAInstrument(pool, instrument('cta-adviser-v1', 'adviser-approved')));   // never overwritten
  assert.equal(await statusOf('cta-pending'), undefined);
});

test('author-reviewed (migration 015) is accepted, offered for the ordered-choice CTA, and updatable to adviser-approved', async () => {
  const { OFFERED_REVIEW_STATUSES, AUTHOR_REVIEW_STATUS } = await import('../../src/domain/cta/review-status.js');
  const { setCTAReviewStatus } = await import('../../src/persistence/cta-ordered-publication.js');
  assert.equal(AUTHOR_REVIEW_STATUS, 'author-reviewed');
  assert.deepEqual([...OFFERED_REVIEW_STATUSES].sort(), ['adviser-approved', 'author-reviewed', 'expert-approved']);
  assert.equal(isResearchReviewStatus('author-reviewed'), false, 'author review is not an adviser approval');
  await pool.query(`INSERT INTO cta_instruments (id, tasks, rubric_version, rubric_descriptors, review_reference, review_status, format, content)
    VALUES ('cta-oc', $1, 'r', '{}', 'Reviewed by the author on 2026-11-25; adviser review pending.', 'author-reviewed', 'ordered-choice', '{}')`, [JSON.stringify(instrument('x').tasks)]);
  const dry = await setCTAReviewStatus(pool, 'cta-oc', 'adviser-approved', 'Content review by the thesis adviser (fixture)');
  assert.deepEqual([dry.mode, dry.from, dry.to], ['dry-run', 'author-reviewed', 'adviser-approved']);
  assert.equal(await statusOf('cta-oc'), 'author-reviewed', 'a dry run writes nothing');
  await setCTAReviewStatus(pool, 'cta-oc', 'adviser-approved', 'Content review by the thesis adviser (fixture)', { write: true });
  assert.equal(await statusOf('cta-oc'), 'adviser-approved');
  await assert.rejects(setCTAReviewStatus(pool, 'cta-oc', 'cvi-approved', 'x'), /Unknown review status/);
  await assert.rejects(setCTAReviewStatus(pool, 'cta-oc', 'adviser-approved', ' '), /review reference/);
});
