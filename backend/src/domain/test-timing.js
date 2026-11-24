// Optional per-question timing sent with a test submission (browser-recorded). It is research
// data only: it never affects scoring, validation or the response. So nothing here throws: a
// missing or malformed timing field gives no rows, and each malformed entry is dropped.
export const TEST_TIMING_VERSION = 'test-timing-v1';
const MAX_MS = 86_400_000, MAX_CHANGES = 10_000;
const ms = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_MS ? Math.round(v) : undefined);

// timing: [{ position (0-based), activeMs, firstAnswerMs (or null), answerChanges }]
export function sanitizeTiming(timing, itemCount) {
  if (!Array.isArray(timing)) return [];
  const rows = new Map();
  for (const entry of timing.slice(0, itemCount * 2)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { position, activeMs, firstAnswerMs, answerChanges } = entry;
    if (!Number.isInteger(position) || position < 0 || position >= itemCount || rows.has(position)) continue;
    const active = ms(activeMs), first = firstAnswerMs === null || firstAnswerMs === undefined ? null : ms(firstAnswerMs);
    if (active === undefined || first === undefined) continue;
    if (!Number.isInteger(answerChanges) || answerChanges < 0 || answerChanges > MAX_CHANGES) continue;
    rows.set(position, { position, activeMs: active, firstAnswerMs: first, answerChanges });
  }
  return [...rows.values()].sort((a, b) => a.position - b.position);
}
