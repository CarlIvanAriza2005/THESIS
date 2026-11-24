import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fleissKappa, interpretKappa, interpretMean, meetsThreshold, APPLICABLE, DESCRIPTORS, EXPECTED_RATERS,
  ACCEPTABILITY_THRESHOLD, KAPPA_SUBSTANTIAL } from '../../src/analysis/rating-rubric.js';

// Fleiss (1971) worked example: 10 subjects, 14 raters, 5 categories; kappa = 0.210.
const FLEISS_COUNTS = [[0, 0, 0, 0, 14], [0, 2, 6, 4, 2], [0, 0, 3, 5, 6], [0, 3, 9, 2, 0], [2, 2, 8, 1, 1],
  [7, 7, 0, 0, 0], [3, 2, 6, 3, 0], [2, 5, 3, 2, 2], [6, 5, 2, 1, 0], [0, 2, 2, 3, 7]];
const toRatings = row => row.flatMap((count, j) => Array(count).fill(j + 1));

test('the rubric matches the adopted design: one rater (the adviser), 4.00 threshold, kappa 0.61 when 2+ raters, criteria per output kind', () => {
  assert.equal(EXPECTED_RATERS, 1);
  assert.equal(ACCEPTABILITY_THRESHOLD, 4);
  assert.equal(KAPPA_SUBSTANTIAL, 0.61);
  assert.deepEqual(APPLICABLE.explanation, ['clarity', 'accuracy', 'relevance']);
  assert.deepEqual(APPLICABLE.exercise, ['clarity', 'accuracy', 'relevance', 'variety']);
  assert.match(DESCRIPTORS.explanation.accuracy, /correctly identifies the logical error/);
  for (const c of ['clarity', 'accuracy', 'relevance']) assert.match(DESCRIPTORS.exercise[c], /^DRAFT:/);
});

test('Fleiss kappa reproduces the published worked example', () => {
  assert.equal(Math.round(fleissKappa(FLEISS_COUNTS.map(toRatings)) * 1000) / 1000, 0.21);
});

test('Fleiss kappa: perfect agreement is 1, a single category is undefined, ragged input is refused', () => {
  assert.equal(fleissKappa([[5, 5, 5], [3, 3, 3], [1, 1, 1]]), 1);
  assert.equal(fleissKappa([[4, 4, 4], [4, 4, 4]]), null);
  assert.equal(fleissKappa([[4, 4, 4]]), null);
  assert.throws(() => fleissKappa([[4, 4], [4, 4, 4]]), /same number/);
  assert.throws(() => fleissKappa([[4, 9], [4, 4]]), /outside/);
  assert.equal(interpretKappa(0.61), 'substantial');
  assert.equal(interpretKappa(0.6), 'moderate');
  assert.equal(interpretKappa(null).startsWith('undefined'), true);
});

test('Table 3-9 bands use two-decimal means; the 4.00 check uses the exact mean', () => {
  assert.deepEqual(interpretMean(4.21), { verbal: 'Strongly Agree', qualitative: 'Highly Acceptable' });
  assert.deepEqual(interpretMean(4.2), { verbal: 'Agree', qualitative: 'Acceptable' });
  assert.deepEqual(interpretMean(4.205), { verbal: 'Strongly Agree', qualitative: 'Highly Acceptable' }); // rounds to 4.21
  assert.deepEqual(interpretMean(3.41), { verbal: 'Agree', qualitative: 'Acceptable' });
  assert.deepEqual(interpretMean(2.61), { verbal: 'Moderately Agree', qualitative: 'Moderately Acceptable' });
  assert.deepEqual(interpretMean(1.81), { verbal: 'Disagree', qualitative: 'Slightly Acceptable' });
  assert.deepEqual(interpretMean(1.8), { verbal: 'Strongly Disagree', qualitative: 'Not Acceptable' });
  assert.equal(meetsThreshold(4), true);
  assert.equal(meetsThreshold(4199 / 1050), false); // displays as 4.00 but is below
  assert.equal(meetsThreshold(null), false);
});
