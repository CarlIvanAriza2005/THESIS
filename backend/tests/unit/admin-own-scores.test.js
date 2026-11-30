import test from 'node:test';
import assert from 'node:assert/strict';
import { adminDashboard } from '../../src/analysis/admin-dashboard.js';
import { analyzeStudy } from '../../src/analysis/study-analysis.js';

// Participant list: every student's own Pre % / Post %, whatever test version they took;
// since 2026-11-29 (adviser-approved) scores on other versions count in the statistics, converted
// to the study form by proportion; analyzeStudy does this only when asked (convertOtherVersions).
const items = (pseudonym, kind, testSetId, correct, total) => Array.from({ length: total }, (_, i) => ({
  pseudonym, kind, testSetId, position: i + 1, connective: 'negation', level: 2, steps: 0, isCorrect: i < correct }));
const student = (pseudonym, pre, post) => ({ pseudonym, practiceAttempts: 0, pretestCorrect: pre ? 1 : null, pretestTotal: pre ? 1 : null,
  posttestCorrect: post ? 1 : null, posttestTotal: post ? 1 : null, testAccount: false });

const data = {
    students: [student('S-a', true, true), student('S-b', true, true), student('S-c', true, true), student('S-d', true, false), student('S-e', true, true), student('S-f', true, true)],
    testItems: [
      ...items('S-a', 'pretest', 'pretest-v5', 9, 15), ...items('S-a', 'posttest', 'posttest-v5', 12, 15),
      ...items('S-b', 'pretest', 'pretest-v5', 6, 15), ...items('S-b', 'posttest', 'posttest-v5', 15, 15),
      ...items('S-c', 'pretest', 'pretest-v6', 10, 20), ...items('S-c', 'posttest', 'posttest-v6', 15, 20),
      // Two versions of the pre-test: the first (v5) is the pre-test.
      ...items('S-d', 'pretest', 'pretest-v5', 3, 15), ...items('S-d', 'pretest', 'pretest-v6', 18, 20),
      // Pre-test v5, post-test v6: the pre-test is shown converted to v6 (11/15 -> 14.7 -> 15/20, whole numbers).
      // 2026-11-29: v5 pairs are shown converted to v6 as well.
      ...items('S-e', 'pretest', 'pretest-v5', 11, 15), ...items('S-e', 'posttest', 'posttest-v6', 11, 20),
      ...items('S-f', 'pretest', 'pretest-v5', 7, 15), ...items('S-f', 'posttest', 'posttest-v5', 10, 15),
    ],
};

test('students on another test version get their own score and are counted, converted, in the statistics', () => {
  const d = adminDashboard(data);
  assert.deepEqual(d.studyForms, { pretest: 'pretest-v5', posttest: 'posttest-v5' });
  const row = p => d.participants.find(x => x.pseudonym === p);
  assert.deepEqual([row('S-a').pre, row('S-a').post, row('S-a').gain, row('S-a').preInStatistics], [60, 80, 20, true]);
  const c = row('S-c');
  assert.deepEqual([c.pre, c.post, c.gain, c.preForm, c.postForm, c.preInStatistics, c.postInStatistics],
    [50, 75, 25, 'pretest-v6', 'posttest-v6', true, true]);
  const dd = row('S-d');
  // S-d took pretest-v5 and later pretest-v6: the first pre-test (v5) is the pre-test, shown and
  // counted (2026-11-29); the later v6 one is not a pre-test.
  assert.deepEqual([dd.pre, dd.post, dd.gain, dd.preForm, dd.preConverted.from, dd.preInStatistics], [20, null, null, 'pretest-v6', 'pretest-v5', true]);
  const e = row('S-e');
  assert.equal(e.preForm, 'pretest-v6');
  assert.deepEqual(e.preConverted, { testSetId: 'pretest-v6', from: 'pretest-v5', fromCorrect: 11, fromTotal: 15, correct: 15, total: 20 });
  assert.equal(c.preConverted, null);
  // 2026-11-29: every older-version score, pre-test and post-test, is shown on the newest version (v6).
  const sa = row('S-a');
  assert.deepEqual([sa.preForm, sa.postForm], ['pretest-v6', 'posttest-v6']);
  assert.deepEqual(sa.preConverted, { testSetId: 'pretest-v6', from: 'pretest-v5', fromCorrect: 9, fromTotal: 15, correct: 12, total: 20 });
  assert.deepEqual(sa.postConverted, { testSetId: 'posttest-v6', from: 'posttest-v5', fromCorrect: 12, fromTotal: 15, correct: 16, total: 20 });
  assert.equal(c.postConverted, null);
  assert.equal(e.postConverted, null);
  // S-c (v6 only) is analysed converted; the summary lists it.
  assert.equal(d.results.scores.find(s => s.pseudonym === 'S-c').pre, 50);
  assert.equal(d.results.prePost.n, 5);   // S-a, S-b, S-c, S-e, S-f (S-d has no post-test)
  assert.deepEqual(d.summary.converted.map(c => c.testSetId).sort(), ['posttest-v6', 'posttest-v6', 'pretest-v6']);
  assert.equal(d.results.reliability.find(r => r.form === 'pretest').n, 5, 'KR-20 only on the study form items');
});

test('without convertOtherVersions the analysis uses only the study forms (the Chapter 4 script default)', () => {
  const r = analyzeStudy(data);
  assert.equal(r.scores.find(s => s.pseudonym === 'S-c').pre, null);
  assert.equal(r.prePost.n, 3);   // only the v5 pairs: S-a, S-b, S-f
  assert.deepEqual(r.sample.converted, []);
});
