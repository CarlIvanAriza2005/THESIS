import { deriveRemediationEpisodes } from '../domain/rule-engine/remediation-episodes.js';

const CONNECTIVE_OF = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };
const rate = (violated, total) => (total ? violated / total : null);

// Per-episode measurements for one student's practice history (oldest first;
// each { attemptId, evidence, profile }). Episodes follow remediation-v2 and are
// derived retrospectively: this measures what the evidence shows, whether or not
// the Study Plan was shown to the student.
//   before         attempts with evidence for the misconception up to and including the one that opened the episode
//   afterOpen      attempts with evidence after opening, until resolution (or the end of the history)
//   afterResolve   attempts with evidence after resolution (recurrence)
export function episodeMetrics(sequence) {
  const episodes = deriveRemediationEpisodes(sequence);
  const index = new Map(sequence.map((a, i) => [a.attemptId, i]));
  const counts = {};
  return episodes.map(e => {
    const v = e.violationIdentifier;
    const opened = index.get(e.openedAt);
    const resolved = e.resolvedAt ? index.get(e.resolvedAt) : null;
    // Episodes for the same misconception never overlap, so the window starts after the previous one ended.
    const evidence = (from, to) => sequence.slice(from, to).map(a => a.evidence[v]).filter(Boolean);
    const tally = list => ({ total: list.length, violated: list.filter(o => o === 'violated').length });
    const previousEnd = counts[v]?.end ?? 0;
    const before = tally(evidence(previousEnd, opened + 1));
    const afterOpen = tally(evidence(opened + 1, resolved === null ? sequence.length : resolved + 1));
    const nextOpen = episodes.find(x => x.violationIdentifier === v && index.get(x.openedAt) > opened);
    const afterResolve = resolved === null ? null : tally(evidence(resolved + 1, nextOpen ? index.get(nextOpen.openedAt) + 1 : sequence.length));
    counts[v] = { n: (counts[v]?.n ?? 0) + 1, end: resolved === null ? sequence.length : resolved + 1 };
    return {
      violationIdentifier: v, connective: CONNECTIVE_OF[v.split('_')[0]], episodeNumber: counts[v].n, version: e.version,
      status: e.status === 'resolved' ? 'resolved' : e.escalated ? 'needs-support' : 'open',
      openedAtAttempt: opened + 1, resolvedAtAttempt: resolved === null ? null : resolved + 1,
      attemptsToResolve: resolved === null ? null : resolved - opened,
      evidenceBefore: before.total, violatedBefore: before.violated, rateBefore: rate(before.violated, before.total),
      evidenceAfterOpen: afterOpen.total, violatedAfterOpen: afterOpen.violated, rateAfterOpen: rate(afterOpen.violated, afterOpen.total),
      relapses: e.relapses, escalated: e.escalated,
      evidenceAfterResolution: afterResolve?.total ?? null, recurredAfterResolution: afterResolve ? afterResolve.violated : null,
    };
  });
}

export const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const mean = values => (values.length ? values.reduce((s, x) => s + x, 0) / values.length : null);

// Aggregates per misconception across all exported episodes.
export function summarizeEpisodes(episodes) {
  const groups = new Map();
  for (const e of episodes) groups.set(e.violationIdentifier, [...(groups.get(e.violationIdentifier) ?? []), e]);
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([violationIdentifier, list]) => {
    const resolved = list.filter(e => e.status === 'resolved');
    return { violationIdentifier, episodes: list.length, resolved: resolved.length, needsSupport: list.filter(e => e.status === 'needs-support').length,
      resolutionRate: list.length ? resolved.length / list.length : null,
      medianAttemptsToResolve: median(resolved.map(e => e.attemptsToResolve)),
      meanRateBefore: mean(list.map(e => e.rateBefore).filter(x => x !== null)),
      meanRateAfterOpen: mean(list.map(e => e.rateAfterOpen).filter(x => x !== null)),
      resolvedThatRecurred: resolved.filter(e => e.recurredAfterResolution > 0).length };
  });
}
