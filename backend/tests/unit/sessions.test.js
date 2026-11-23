import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_GAP_MINUTES, reconstructSessions, sessionColumns, summarizeSessions } from '../../src/analysis/sessions.js';

const T0 = Date.parse('2026-12-01T08:00:00Z');
const at = minutes => new Date(T0 + minutes * 60_000);
const practice = minutes => ({ kind: 'practice', start: at(minutes) });
const testRun = (kind, from, to) => ({ kind, start: at(from), end: to === undefined ? undefined : at(to) });

test('the gap constant is 20 minutes', () => {
  assert.equal(SESSION_GAP_MINUTES, 20);
});

test('no activity gives no sessions', () => {
  assert.deepEqual(reconstructSessions([]), []);
  assert.deepEqual(sessionColumns([]), { sessions: 0, sessionMinutes: 0, practiceSessions: 0, testsInOneSession: null });
});

test('a gap of exactly 20 minutes joins; anything longer splits', () => {
  assert.equal(reconstructSessions([practice(0), practice(20)]).length, 1);
  const split = reconstructSessions([practice(0), { kind: 'practice', start: new Date(at(20).getTime() + 1) }]);
  assert.equal(split.length, 2);
  assert.deepEqual(split.map(s => s.practiceAttempts), [1, 1]);
});

test('a long test is continuous activity and never splits a session', () => {
  // 45-minute pre-test with no recorded events inside it, then practice, then post-test.
  const sessions = reconstructSessions([testRun('pretest', 0, 45), practice(50), practice(70), practice(88), testRun('posttest', 105, 150)]);
  assert.equal(sessions.length, 1);
  assert.deepEqual(sessions[0], { minutes: 150, kinds: ['posttest', 'practice', 'pretest'], practiceAttempts: 3 });
  assert.deepEqual(sessionColumns(sessions), { sessions: 1, sessionMinutes: 150, practiceSessions: 1, testsInOneSession: true });
});

test('a gap inside practice splits, and the merge follows the latest end, not the latest start', () => {
  // The practice at 10 starts inside the 0-40 test; the session must still end at 40,
  // so practice at 55 (15 minutes later) joins. Practice at 200 starts a new session.
  const sessions = reconstructSessions([practice(10), testRun('pretest', 0, 40), practice(55), practice(200)]);
  assert.deepEqual(sessions.map(s => [s.minutes, s.practiceAttempts]), [[55, 2], [0, 1]]);
});

test('input order does not matter', () => {
  const events = [practice(0), practice(5), practice(60), testRun('pretest', -30, -2)];
  assert.deepEqual(reconstructSessions(events), reconstructSessions([...events].reverse()));
});

test('an unsubmitted test counts only its start', () => {
  const sessions = reconstructSessions([testRun('posttest', 0), practice(25)]);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].minutes, 0);
});

test('testsInOneSession is false when practice or a test falls outside the test session, null when a test is missing', () => {
  const preOnly = reconstructSessions([testRun('pretest', 0, 30), practice(35)]);
  assert.equal(sessionColumns(preOnly).testsInOneSession, null);
  const testsApart = reconstructSessions([testRun('pretest', 0, 30), practice(35), testRun('posttest', 300, 330)]);
  assert.equal(sessionColumns(testsApart).testsInOneSession, false);
  const strayPractice = reconstructSessions([practice(-120), testRun('pretest', 0, 30), practice(35), testRun('posttest', 40, 70)]);
  assert.deepEqual(sessionColumns(strayPractice), { sessions: 2, sessionMinutes: 70, practiceSessions: 2, testsInOneSession: false });
});

test('the summary counts students and takes medians', () => {
  const students = [
    { sessions: 1, sessionMinutes: 150, testsInOneSession: true },
    { sessions: 2, sessionMinutes: 100, testsInOneSession: false },
    { sessions: 1, sessionMinutes: 120, testsInOneSession: null },
  ];
  assert.deepEqual(summarizeSessions(students), { gapMinutes: 20, studentsWithOneSession: 2, medianSessions: 1,
    medianSessionMinutes: 120, studentsWithBothTests: 2, studentsWithTestsInOneSession: 1 });
});
