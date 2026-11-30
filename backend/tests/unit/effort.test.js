import test from 'node:test';
import assert from 'node:assert/strict';
import { itemThresholds, responseTimeEffort, answerPatterns, itemKey, thresholdMs } from '../../src/analysis/effort.js';

const item = (position, extra = {}, kind = 'pretest') => ({ kind, testSetId: `${kind}-v3`, position, ...extra });

test('rule-based thresholds: 2 s plus 1 s per intermediate step (base 2 s since 2026-11-29)', () => {
  assert.equal(thresholdMs(0), 2000);
  assert.equal(thresholdMs(1), 3000);
  assert.equal(thresholdMs(2), 4000);
  assert.equal(thresholdMs(''), 2000, 'missing step count -> no steps');
  const t = itemThresholds([item(1, { steps: 0 }), item(2, { steps: 2 }), item(2, { steps: 2 }), item(3, { steps: '1' })]);
  assert.deepEqual(t.get(itemKey(item(1))), { steps: 0, thresholdMs: 2000 });
  assert.deepEqual(t.get(itemKey(item(2))), { steps: 2, thresholdMs: 4000 });
  assert.deepEqual(t.get(itemKey(item(3))), { steps: 1, thresholdMs: 3000 }, 'CSV strings are read as numbers');
  assert.equal(t.size, 3);
});

test('RTE: share of timed items at or above the threshold; flagged below 0.90', () => {
  // Fifteen items: items 1-10 have no steps (2 s), items 11-15 have one step (3 s).
  const items = Array.from({ length: 15 }, (_, i) => item(i + 1, { steps: i < 10 ? 0 : 1 }));
  const thresholds = itemThresholds(items);
  const times = rapid => items.map((it, i) => ({ ...it, activeMs: i < rapid ? 1500 : 20000 }));
  assert.deepEqual(responseTimeEffort(times(1), thresholds), { timedItems: 15, solutionBehaviour: 14, rte: 14 / 15, flagged: false });   // 0.9333
  const two = responseTimeEffort(times(2), thresholds);   // 13/15 = 0.8667
  assert.deepEqual([two.solutionBehaviour, two.flagged], [13, true]);
  assert.ok(Math.abs(two.rte - 0.8667) < 1e-4);
  // At exactly the threshold counts as solution behaviour; a one-step item needs 3 s, not 2 s.
  assert.equal(responseTimeEffort([{ ...items[0], activeMs: 2000 }, { ...items[10], activeMs: 3000 }, { ...items[11], activeMs: 2999 }], thresholds).solutionBehaviour, 2);
  assert.equal(responseTimeEffort([{ ...items[10], activeMs: 2500 }], thresholds).solutionBehaviour, 0);
  // 9 of 10 = 0.90 is not flagged (strictly below 0.90 is).
  assert.equal(responseTimeEffort(items.slice(0, 10).map((it, i) => ({ ...it, activeMs: i ? 9000 : 100 })), thresholds).flagged, false);
  // An item without a known step count uses 2 s.
  assert.equal(responseTimeEffort([item(99, { activeMs: 2000 })], thresholds).solutionBehaviour, 1);
  assert.equal(responseTimeEffort([item(99, { activeMs: 1999 })], thresholds).solutionBehaviour, 0);
  // Untimed responses do not count; with none timed, RTE is null and nothing is flagged.
  assert.deepEqual(responseTimeEffort([item(1, { activeMs: '' }), item(2, { activeMs: null })], thresholds), { timedItems: 0, solutionBehaviour: 0, rte: null, flagged: false });
});

test('answer patterns: all the same, or strictly alternating, across a test (3+ answers)', () => {
  assert.deepEqual(answerPatterns([true, true, true, true]), { allSame: true, alternating: false });
  assert.deepEqual(answerPatterns(['false', 'false', 'false']), { allSame: true, alternating: false });
  assert.deepEqual(answerPatterns([true, false, true, false, true]), { allSame: false, alternating: true });
  assert.deepEqual(answerPatterns([false, true, false]), { allSame: false, alternating: true });
  assert.deepEqual(answerPatterns([true, false, false, true]), { allSame: false, alternating: false });
  assert.deepEqual(answerPatterns([true, true]), { allSame: false, alternating: false });
});
