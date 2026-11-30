// Test-taking effort (Chapter 4 data screening). Author decision of 2026-11-25: no pilot group,
// so thresholds are rule-based instead of pilot-derived. Base lowered from 3 s to 2 s on
// 2026-11-29 (author decision): about 2 s to read a short formula and give one answer, plus 1 s
// for each further answer (intermediate step).
//
// Response Time Effort (Wise & Kong, 2005). A response is a rapid guess when its active time is
// under the item's threshold: 2 seconds plus 1 second per intermediate step of that item. A
// response at or above the threshold is solution behaviour. RTE is a student's share of timed
// items with solution behaviour on a test; RTE < 0.90 is flagged. The response time is the active
// on-screen time on the question (test_response_timings).
//
// Answer patterns: the final answers across a test all the same, or strictly alternating
// (T, F, T, F, ...). Computed where the answers are (the export); only the flags leave.
export const RTE_BASE_MS = 2000;
export const RTE_PER_STEP_MS = 1000;
export const RTE_FLAG_BELOW = 0.90;
export const itemKey = ({ kind, testSetId, position }) => `${kind}|${testSetId}|${Number(position)}`;
export const thresholdMs = steps => RTE_BASE_MS + RTE_PER_STEP_MS * Math.max(0, Number(steps) || 0);

// items: [{ kind, testSetId, position, steps }] (e.g. test-items.csv rows; duplicates are fine).
// Returns a Map itemKey -> { steps, thresholdMs }.
export function itemThresholds(items) {
  const out = new Map();
  for (const item of items) {
    const key = itemKey(item);
    if (!out.has(key)) out.set(key, { steps: Math.max(0, Number(item.steps) || 0), thresholdMs: thresholdMs(item.steps) });
  }
  return out;
}

// timings: one student's rows for one test [{ kind, testSetId, position, activeMs }].
// An item missing from thresholds uses the 0-step threshold (2 s).
// Returns { timedItems, solutionBehaviour, rte, flagged } (rte null when nothing is timed).
export function responseTimeEffort(timings, thresholds, { flagBelow = RTE_FLAG_BELOW } = {}) {
  const timed = timings.filter(t => t.activeMs !== '' && t.activeMs !== null && t.activeMs !== undefined && Number.isFinite(Number(t.activeMs)));
  const solution = timed.filter(t => Number(t.activeMs) >= (thresholds.get(itemKey(t))?.thresholdMs ?? RTE_BASE_MS)).length;
  const rte = timed.length ? solution / timed.length : null;
  return { timedItems: timed.length, solutionBehaviour: solution, rte, flagged: rte !== null && rte < flagBelow };
}

// values: one test's final answers in item order (booleans). Patterns need at least 3 answers.
export function answerPatterns(values) {
  const v = values.map(x => x === true || x === 'true');
  if (v.length < 3) return { allSame: false, alternating: false };
  return { allSame: v.every(x => x === v[0]), alternating: v.every((x, i) => i === 0 || x !== v[i - 1]) };
}
