import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTiming } from '../../src/domain/test-timing.js';

test('valid timing entries are kept, rounded and ordered by position', () => {
  assert.deepEqual(sanitizeTiming([
    { position: 1, activeMs: 2500.6, firstAnswerMs: 900.2, answerChanges: 2 },
    { position: 0, activeMs: 1000, firstAnswerMs: null, answerChanges: 0 },
  ], 2), [
    { position: 0, activeMs: 1000, firstAnswerMs: null, answerChanges: 0 },
    { position: 1, activeMs: 2501, firstAnswerMs: 900, answerChanges: 2 },
  ]);
});

test('missing or malformed timing never throws; bad entries are dropped one by one', () => {
  for (const timing of [undefined, null, 'x', 42, {}, [null], [[]]]) assert.deepEqual(sanitizeTiming(timing, 3), []);
  const kept = sanitizeTiming([
    { position: 0, activeMs: -1, firstAnswerMs: null, answerChanges: 0 },          // negative time
    { position: 1, activeMs: 'fast', firstAnswerMs: null, answerChanges: 0 },      // not a number
    { position: 2, activeMs: 10, firstAnswerMs: 5, answerChanges: 1.5 },           // fractional count
    { position: 3, activeMs: 10, firstAnswerMs: 5, answerChanges: 1 },             // beyond the test
    { position: 2, activeMs: 10, firstAnswerMs: 99_999_999_999, answerChanges: 1 },// absurd time
    { position: 2, activeMs: 20, firstAnswerMs: 3, answerChanges: 4 },             // valid
    { position: 2, activeMs: 30, firstAnswerMs: 3, answerChanges: 4 },             // duplicate position
  ], 3);
  assert.deepEqual(kept, [{ position: 2, activeMs: 20, firstAnswerMs: 3, answerChanges: 4 }]);
});
