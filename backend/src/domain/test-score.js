// Display-only conversion of a test score to the current form length (author decision 2026-11-26:
// tests went from 15 to 20 items; earlier 15-item results are shown "out of 20" as well).
// The stored responses and the raw correct / total are never changed; this value is derived at
// read time, always shown labelled with the raw score, and never used by the analysis
// (study-analysis.js works on per-item responses and percentages).
export const TEST_SCORE_SCALE = 20;

// Proportional conversion: 12 of 15 -> 16 of 20; 13 of 15 -> 17.3 of 20 (one decimal).
// Null when the test already has TEST_SCORE_SCALE items or has no items.
export function convertedScore(correct, total, scale = TEST_SCORE_SCALE) {
  if (!Number.isInteger(correct) || !Number.isInteger(total) || total <= 0 || total === scale) return null;
  return { correct: Math.round(correct * scale / total * 10) / 10, total: scale };
}
