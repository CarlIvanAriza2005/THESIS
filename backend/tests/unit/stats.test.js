import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../src/analysis/stats.js';
import { interpretMean } from '../../src/analysis/rating-rubric.js';

// Known answers from SciPy / R. Matched to 6 significant decimals (the brief asks for 4).
const close = (actual, expected, tol = 5e-7, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)), `${label}: ${actual} vs ${expected}`);
const A = { pre: [8, 10, 12, 9, 14, 11, 7, 13, 10, 12], post: [14, 15, 17, 12, 20, 16, 13, 18, 13, 19] };
const B = { pre: [10, 12, 9, 8, 11, 13, 7, 10, 12, 9], post: [15, 11, 12, 15, 9, 17, 13, 19, 20, 19] };
const gains = d => d.post.map((v, i) => v - d.pre[i]);
const pct = xs => xs.map(v => v / 25 * 100);

test('A: normal gains -> paired t, Cohen d, Hake g; Wilcoxon normal approximation with ties', () => {
  const sw = S.shapiroWilk(gains(A));
  close(sw.W, 0.878960, 1e-6, 'W'); close(sw.p, 0.126950, 1e-6, 'p');
  const t = S.pairedT(A.pre, A.post);
  close(t.t, 12.534248, 1e-6, 't'); assert.equal(t.df, 9);
  close(t.p, 5.308584e-07, 1e-6, 'p'); close(t.cohensD, 3.963677, 1e-6, 'd');
  const [pre, post] = [S.mean(pct(A.pre)), S.mean(pct(A.post))];
  close(pre, 42.4, 1e-9); close(post, 62.8, 1e-9);
  close(S.hake(pre, post), 0.354167, 1e-6, 'class g');
  close(S.mean(pct(A.pre).map((p, i) => S.hake(p, pct(A.post)[i]))), 0.364945, 1e-6, 'mean g');
  const w = S.wilcoxonSignedRank(A.pre, A.post);
  assert.match(w.method, /normal approximation/);
  close(w.p, 0.005448, 1e-6, 'wilcoxon p');
  assert.equal(S.cohensDLabel(t.cohensD), 'large');
  assert.equal(S.hakeLabel(0.354167), 'medium');
});

test('B: exact Wilcoxon, rank-biserial, t-test', () => {
  const sw = S.shapiroWilk(gains(B));
  close(sw.W, 0.937384, 1e-6); close(sw.p, 0.524290, 1e-6);
  const t = S.pairedT(B.pre, B.post);
  close(t.t, 3.861741, 1e-6); close(t.p, 3.836850e-03, 1e-6); close(t.cohensD, 1.221190, 1e-6);
  const w = S.wilcoxonSignedRank(B.pre, B.post);
  assert.equal(w.method, 'exact');
  assert.deepEqual([w.T, w.Tplus, w.Tminus], [3, 52, 3]);
  close(w.p, 0.009766, 1e-6); close(w.rankBiserial, 0.890909, 1e-6);
  // The normal approximation R would give for the same data (continuity corrected).
  const n = 10, z0 = w.Tplus - n * (n + 1) / 4, sigma = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24);
  const z = (z0 - Math.sign(z0) * 0.5) / sigma;
  close(2 * Math.min(S.pnorm(z), S.pnormUpper(z)), 0.014433, 1e-6);
});

test('C: Shapiro-Wilk on skewed data', () => {
  const sw = S.shapiroWilk([1, 1, 1, 2, 2, 3, 9, 12, 15, 20]);
  close(sw.W, 0.810482, 1e-6); close(sw.p, 0.019435, 1e-6);
  assert.equal(S.isNormal(sw), false);
});

test('D: CTA percentages, Pearson and Spearman against the A gains', () => {
  const cta = [30, 34, 40, 25, 44, 33, 29, 41, 27, 39].map(r => (r - 12) / 36 * 100);
  [50, 61.111111, 77.777778, 36.111111, 88.888889, 58.333333, 47.222222, 80.555556, 41.666667, 75].forEach((e, i) => close(cta[i], e, 1e-8));
  const p = S.pearson(gains(A), cta), s = S.spearman(gains(A), cta);
  close(p.r, 0.567605, 1e-6); close(p.p, 0.086993, 1e-6); assert.equal(p.n, 10);
  close(s.rho, 0.432236, 1e-6); close(s.p, 0.212211, 1e-6);
});

test('E and F: KR-20 equals alpha on 0/1 data; alpha on Likert data', () => {
  const E = ['11011', '10010', '11111', '00010', '11001', '11110'].map(r => [...r].map(Number));
  close(S.kr20(E), 0.576923, 1e-6); close(S.cronbachAlpha(E), S.kr20(E), 1e-12);
  close(S.cronbachAlpha([[4, 5, 4, 4], [3, 3, 4, 3], [5, 5, 5, 4], [2, 3, 2, 3], [4, 4, 5, 5], [3, 4, 3, 3], [5, 4, 5, 5]]), 0.905660, 1e-6);
  assert.equal(S.reliabilityLabel(0.85), 'good'); assert.equal(S.reliabilityLabel(0.72), 'acceptable');
});

test('G: ICC(2,1), ICC(2,k) and ICC(3,1)', () => {
  const r = S.icc([[30, 32], [34, 33], [40, 41], [25, 28], [44, 44], [33, 30], [29, 31], [41, 39], [27, 27], [39, 40]]);
  close(r.icc2_1, 0.957674, 1e-6); close(r.icc2_k, 0.978380, 1e-6); close(r.icc3_1, 0.954410, 1e-6);
});

test('H: Table 3-9 boundaries', () => {
  assert.equal(interpretMean(4.21).verbal, 'Strongly Agree');
  assert.equal(interpretMean(4.20).verbal, 'Agree');
  assert.equal(interpretMean(3.41).verbal, 'Agree');
  assert.equal(interpretMean(3.40).verbal, 'Moderately Agree');
  assert.equal(interpretMean(1.80).verbal, 'Strongly Disagree');
  assert.equal(interpretMean(4.21).qualitative, 'Highly Acceptable');
});

test('edge cases follow R: zero differences force the normal approximation; n = 3 exact SW p; constant data', () => {
  const w = S.wilcoxonSignedRank([1, 2, 3, 4, 5, 6, 7], [1, 4, 6, 8, 10, 12, 14]);   // one zero, no ties otherwise
  assert.equal(w.zeros, 1); assert.equal(w.n, 6); assert.match(w.method, /normal approximation/);
  const sw3 = S.shapiroWilk([1, 2, 4]);
  assert.ok(sw3.W > 0.9 && sw3.p > 0 && sw3.p <= 1);
  assert.equal(S.shapiroWilk([5, 5, 5, 5]).W, null);
  close(S.tQuantile(0.975, 9), 2.262157, 1e-6, 't quantile');
  close(S.qnorm(0.975), 1.959964, 1e-6, 'z quantile');
});
