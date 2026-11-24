// Test-taking effort (Chapter 4 data screening).
//
// Response Time Effort (Wise & Kong, 2005). Each item has a time threshold below which a response
// counts as a rapid guess. Here the threshold is NT10: 10% of the mean pilot response time for
// that item, with a floor of 2 seconds; without pilot times for an item, the floor alone. A
// response counts as solution behaviour when its time is at or above the threshold. RTE is a
// student's share of timed items with solution behaviour on a test; RTE < 0.90 is flagged.
// The response time used is the active visible time on the question (test_response_timings).
//
// Answer patterns: the final answers across a test all the same, or strictly alternating
// (T, F, T, F, ...). Computed where the answers are (the export); only the flags leave.
export const RTE_FLOOR_MS = 2000;
export const NT_FRACTION = 0.10;
export const RTE_FLAG_BELOW = 0.90;
export const itemKey = ({ kind, testSetId, position }) => `${kind}|${testSetId}|${Number(position)}`;

// pilotTimings: [{ kind, testSetId, position, activeMs }] from pilot accounts.
// Returns a Map itemKey -> { thresholdMs, pilotN, pilotMeanMs, source: 'NT10' | 'floor' }.
export function itemThresholds(pilotTimings, itemKeys = [], { floorMs = RTE_FLOOR_MS, fraction = NT_FRACTION } = {}) {
  const byItem = new Map();
  for (const t of pilotTimings) {
    const ms = Number(t.activeMs);
    if (!Number.isFinite(ms) || ms < 0) continue;
    const key = itemKey(t);
    if (!byItem.has(key)) byItem.set(key, []);
    byItem.get(key).push(ms);
  }
  const out = new Map();
  for (const key of new Set([...itemKeys, ...byItem.keys()])) {
    const times = byItem.get(key) ?? [];
    const mean = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
    const nt = mean === null ? null : fraction * mean;
    out.set(key, { thresholdMs: nt === null ? floorMs : Math.max(floorMs, nt), pilotN: times.length, pilotMeanMs: mean,
      source: nt !== null && nt > floorMs ? 'NT10' : 'floor' });
  }
  return out;
}

// timings: one student's rows for one test [{ kind, testSetId, position, activeMs }].
// Returns { timedItems, solutionBehaviour, rte, flagged } (rte null when nothing is timed).
export function responseTimeEffort(timings, thresholds, { floorMs = RTE_FLOOR_MS, flagBelow = RTE_FLAG_BELOW } = {}) {
  const timed = timings.filter(t => Number.isFinite(Number(t.activeMs)) && t.activeMs !== '' && t.activeMs !== null);
  const solution = timed.filter(t => Number(t.activeMs) >= (thresholds.get(itemKey(t))?.thresholdMs ?? floorMs)).length;
  const rte = timed.length ? solution / timed.length : null;
  return { timedItems: timed.length, solutionBehaviour: solution, rte, flagged: rte !== null && rte < flagBelow };
}

// values: one test's final answers in item order (booleans). Patterns need at least 3 answers.
export function answerPatterns(values) {
  const v = values.map(x => x === true || x === 'true');
  if (v.length < 3) return { allSame: false, alternating: false };
  return { allSame: v.every(x => x === v[0]), alternating: v.every((x, i) => i === 0 || x !== v[i - 1]) };
}
