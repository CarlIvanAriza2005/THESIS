import test from 'node:test';
import assert from 'node:assert/strict';
import { episodeMetrics, summarizeEpisodes } from '../../src/analysis/remediation-metrics.js';
import { toCsv } from '../../src/analysis/remediation-export.js';

const CX = 'IMP_COUNTEREXAMPLE_ACCEPTED';
const persistent = { type: 'persistent-misconception', evidence: { repeatedViolations: [CX] } };
const a = (n, outcome, profile = null) => ({ attemptId: `a${n}`, evidence: outcome ? { [CX]: outcome } : {}, profile });
const history = [a(1, 'violated'), a(2, 'violated'), a(3, 'correct'), a(4, 'violated', persistent),
  a(5, 'correct'), a(6, null), a(7, 'correct'), a(8, 'correct'), a(9, 'violated')];

test('episode metrics measure the misconception before opening, after opening, and after resolution', () => {
  const [m] = episodeMetrics(history);
  assert.deepEqual(m, {
    violationIdentifier: CX, connective: 'implication', episodeNumber: 1, version: 'remediation-v2', status: 'resolved',
    openedAtAttempt: 4, resolvedAtAttempt: 8, attemptsToResolve: 4,
    evidenceBefore: 4, violatedBefore: 3, rateBefore: 0.75,
    evidenceAfterOpen: 3, violatedAfterOpen: 0, rateAfterOpen: 0,
    relapses: 0, escalated: false, evidenceAfterResolution: 1, recurredAfterResolution: 1,
  });
});

test('a reopened episode measures its own window, and an unresolved one has no resolution figures', () => {
  const metrics = episodeMetrics([...history, a(10, 'violated', persistent), a(11, 'violated'), a(12, 'violated')]);
  assert.equal(metrics.length, 2);
  assert.deepEqual([metrics[0].evidenceAfterResolution, metrics[0].recurredAfterResolution], [2, 2]);
  const second = metrics[1];
  assert.deepEqual({ n: second.episodeNumber, status: second.status, opened: second.openedAtAttempt, toResolve: second.attemptsToResolve,
    before: [second.evidenceBefore, second.violatedBefore], after: [second.evidenceAfterOpen, second.violatedAfterOpen], recur: second.recurredAfterResolution },
  { n: 2, status: 'needs-support', opened: 10, toResolve: null, before: [2, 2], after: [2, 2], recur: null });
  assert.deepEqual(episodeMetrics([a(1, 'violated')]), []);
});

test('the summary aggregates per misconception without inventing values', () => {
  const metrics = [...episodeMetrics(history), ...episodeMetrics([a(1, 'violated', persistent), a(2, 'correct'), a(3, 'correct'), a(4, 'correct')])];
  assert.deepEqual(summarizeEpisodes(metrics), [{ violationIdentifier: CX, episodes: 2, resolved: 2, needsSupport: 0, resolutionRate: 1,
    medianAttemptsToResolve: 3.5, meanRateBefore: 0.875, meanRateAfterOpen: 0, resolvedThatRecurred: 1 }]);
  assert.deepEqual(summarizeEpisodes([]), []);
});

test('CSV output escapes delimiters and leaves missing values empty', () => {
  assert.equal(toCsv([{ a: 'x,y', b: null, c: 'say "hi"' }]), 'a,b,c\n"x,y",,"say ""hi"""\n');
  assert.equal(toCsv([]), '');
});
