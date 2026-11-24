import test from 'node:test';
import assert from 'node:assert/strict';
import { itemThresholds, responseTimeEffort, answerPatterns, itemKey } from '../../src/analysis/effort.js';

const item = (position, activeMs, kind = 'pretest') => ({ kind, testSetId: `${kind}-v3`, position, activeMs });

test('NT10 thresholds: 10% of the mean pilot time per item, floor 2 s, floor alone without pilot data', () => {
  const pilot = [
    item(1, 10000), item(1, 20000), item(1, 30000),   // mean 20 000 -> 10% = 2 000 = floor -> 2 000 (floor)
    item(2, 50000), item(2, 70000),                    // mean 60 000 -> 6 000 (NT10)
    item(3, 5000),                                     // mean 5 000 -> 500 -> floor 2 000
    item(4, 'n/a'), item(4, -5),                       // unusable -> no pilot data
  ];
  const t = itemThresholds(pilot, [itemKey(item(5))]);  // item 5: no pilot rows at all
  assert.deepEqual(t.get(itemKey(item(1))), { thresholdMs: 2000, pilotN: 3, pilotMeanMs: 20000, source: 'floor' });
  assert.deepEqual(t.get(itemKey(item(2))), { thresholdMs: 6000, pilotN: 2, pilotMeanMs: 60000, source: 'NT10' });
  assert.deepEqual(t.get(itemKey(item(3))), { thresholdMs: 2000, pilotN: 1, pilotMeanMs: 5000, source: 'floor' });
  assert.equal(t.has(itemKey(item(4))), false, 'no usable pilot rows and not requested');
  assert.deepEqual(t.get(itemKey(item(5))), { thresholdMs: 2000, pilotN: 0, pilotMeanMs: null, source: 'floor' });
  assert.equal(itemThresholds([item(6, 123456)]).get(itemKey(item(6))).thresholdMs, 12345.6);
});

test('RTE: share of timed items at or above the threshold; flagged below 0.90', () => {
  const thresholds = itemThresholds([item(2, 50000), item(2, 70000)]);   // item 2: 6 000 ms; others: floor 2 000
  const fifteen = n => Array.from({ length: 15 }, (_, i) => item(i + 1, i < n ? 1500 : 30000));
  // One rapid response (item 1 at 1.5 s): 14/15 = 0.9333, not flagged.
  assert.deepEqual(responseTimeEffort(fifteen(1), thresholds), { timedItems: 15, solutionBehaviour: 14, rte: 14 / 15, flagged: false });
  // Two rapid: 13/15 = 0.8667, flagged.
  const two = responseTimeEffort(fifteen(2), thresholds);
  assert.equal(two.solutionBehaviour, 13);
  assert.ok(Math.abs(two.rte - 0.8667) < 1e-4);
  assert.equal(two.flagged, true);
  // Exactly at the threshold counts as solution behaviour; item 2 at 5.9 s is below its 6 s NT10.
  assert.equal(responseTimeEffort([item(1, 2000), item(2, 6000), item(3, 1999.9)], thresholds).solutionBehaviour, 2);
  assert.equal(responseTimeEffort([item(2, 5900)], thresholds).solutionBehaviour, 0);
  // 9 of 10 = 0.90 is not flagged (flag is strictly below 0.90).
  assert.equal(responseTimeEffort(Array.from({ length: 10 }, (_, i) => item(i + 1, i === 0 ? 100 : 9000)), thresholds).flagged, false);
  // Untimed responses do not count; with none timed, RTE is null and nothing is flagged.
  assert.deepEqual(responseTimeEffort([item(1, ''), item(2, null)], thresholds), { timedItems: 0, solutionBehaviour: 0, rte: null, flagged: false });
});

test('answer patterns: all the same, or strictly alternating, across a test (3+ answers)', () => {
  assert.deepEqual(answerPatterns([true, true, true, true]), { allSame: true, alternating: false });
  assert.deepEqual(answerPatterns(['false', 'false', 'false']), { allSame: true, alternating: false });
  assert.deepEqual(answerPatterns([true, false, true, false, true]), { allSame: false, alternating: true });
  assert.deepEqual(answerPatterns([false, true, false]), { allSame: false, alternating: true });
  assert.deepEqual(answerPatterns([true, false, false, true]), { allSame: false, alternating: false });
  assert.deepEqual(answerPatterns([true, true]), { allSame: false, alternating: false });
});
