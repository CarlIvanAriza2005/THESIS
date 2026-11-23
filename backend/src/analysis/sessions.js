import { median } from './remediation-metrics.js';

// Analysis constant, not a system policy: nothing in the running system uses it.
// Activity separated by more than this many minutes starts a new reconstructed session.
export const SESSION_GAP_MINUTES = 20;
const MINUTE = 60_000;

// Reconstructs sessions from one student's activity. Each event is
// { kind: 'practice' | 'pretest' | 'posttest', start: Date, end?: Date }. A practice
// attempt is a single moment; a submitted test is continuous activity from start to
// submission, so a long test never splits a session. An unsubmitted test counts only
// its start. Events are merged while the gap from the running session end to the next
// start is at most the gap limit (exactly 20 minutes still joins).
export function reconstructSessions(events, gapMinutes = SESSION_GAP_MINUTES) {
  const sorted = events.map(e => ({ kind: e.kind, start: +e.start, end: +(e.end ?? e.start) }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const sessions = [];
  for (const e of sorted) {
    const current = sessions.at(-1);
    if (current && e.start - current.end <= gapMinutes * MINUTE) {
      current.end = Math.max(current.end, e.end);
      current.kinds.add(e.kind);
      if (e.kind === 'practice') current.practiceAttempts += 1;
    } else {
      sessions.push({ start: e.start, end: e.end, kinds: new Set([e.kind]), practiceAttempts: e.kind === 'practice' ? 1 : 0 });
    }
  }
  return sessions.map(s => ({ minutes: (s.end - s.start) / MINUTE, kinds: [...s.kinds].sort(), practiceAttempts: s.practiceAttempts }));
}

const round1 = value => (value === null ? null : Math.round(value * 10) / 10);

// Per-student columns for the export: durations and counts only, never timestamps.
// testsInOneSession is true when the pre-test, any practice, and the post-test all fall
// in a single reconstructed session (the single-session design), null when either test
// is missing.
export function sessionColumns(sessions) {
  const withKind = kind => sessions.findIndex(s => s.kinds.includes(kind));
  const pre = withKind('pretest'), post = withKind('posttest');
  return {
    sessions: sessions.length,
    sessionMinutes: round1(sessions.reduce((sum, s) => sum + s.minutes, 0)),
    practiceSessions: sessions.filter(s => s.practiceAttempts > 0).length,
    testsInOneSession: pre === -1 || post === -1 ? null
      : pre === post && sessions.every((s, i) => i === pre || s.practiceAttempts === 0),
  };
}

export function summarizeSessions(students, gapMinutes = SESSION_GAP_MINUTES) {
  const withTests = students.filter(s => s.testsInOneSession !== null);
  return {
    gapMinutes,
    studentsWithOneSession: students.filter(s => s.sessions === 1).length,
    medianSessions: median(students.map(s => s.sessions)),
    medianSessionMinutes: round1(median(students.map(s => s.sessionMinutes))),
    studentsWithBothTests: withTests.length,
    studentsWithTestsInOneSession: withTests.filter(s => s.testsInOneSession).length,
  };
}
