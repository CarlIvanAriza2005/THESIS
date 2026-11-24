// Statistics for the Chapter 4 analysis (manuscript 3.8.3). No dependencies.
// Distribution functions: Lanczos log-gamma, continued-fraction incomplete beta and
// incomplete gamma (Numerical Recipes, tightened to ~1e-15), Wichura's AS241 normal quantile.
// Shapiro-Wilk is a line-by-line port of R's swilk.c (Royston 1995, AS R94).
// Known-answer tests against SciPy/R: tests/unit/stats.test.js.

// --- Descriptives -----------------------------------------------------------
export const sum = xs => xs.reduce((a, b) => a + b, 0);
export const mean = xs => (xs.length ? sum(xs) / xs.length : null);
export function variance(xs, ddof = 1) {
  if (xs.length - ddof <= 0) return null;
  const m = mean(xs);
  return sum(xs.map(x => (x - m) ** 2)) / (xs.length - ddof);
}
export const sd = (xs, ddof = 1) => { const v = variance(xs, ddof); return v === null ? null : Math.sqrt(v); };
export function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
export function describe(xs) {
  return { n: xs.length, mean: mean(xs), sd: sd(xs), median: median(xs),
    min: xs.length ? Math.min(...xs) : null, max: xs.length ? Math.max(...xs) : null };
}

// --- Special functions ----------------------------------------------------------
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

const EPS = 1e-16, FPMIN = 1e-300, MAXIT = 100000;
function betacf(a, b, x) {
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
// Regularized incomplete beta I_x(a, b).
export function ibeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
// Regularized upper incomplete gamma Q(a, x).
function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) {             // series for P, Q = 1 - P
    let ap = a, del = 1 / a, s = del;
    for (let n = 0; n < MAXIT; n++) { ap += 1; del *= x / ap; s += del; if (Math.abs(del) < Math.abs(s) * EPS) break; }
    return 1 - s * Math.exp(-x + a * Math.log(x) - lgamma(a));
  }
  let b = x + 1 - a, c = 1 / FPMIN, d = 1 / b, h = d;   // continued fraction for Q
  for (let i = 1; i < MAXIT; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}
const erfc = x => (x >= 0 ? gammaQ(0.5, x * x) : 2 - gammaQ(0.5, x * x));
// Normal distribution: lower and upper tails computed separately to keep tail precision.
export const pnorm = (z, mu = 0, sigma = 1) => 0.5 * erfc(-(z - mu) / (sigma * Math.SQRT2));
export const pnormUpper = (z, mu = 0, sigma = 1) => 0.5 * erfc((z - mu) / (sigma * Math.SQRT2));

// Wichura (1988) AS241 PPND16: normal quantile, about 1e-16 relative accuracy.
export function qnorm(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const q = p - 0.5;
  if (Math.abs(q) <= 0.425) {
    const r = 0.180625 - q * q;
    return q * (((((((2509.0809287301226727 * r + 33430.575583588128105) * r + 67265.770927008700853) * r
      + 45921.953931549871457) * r + 13731.693765509461125) * r + 1971.5909503065514427) * r + 133.14166789178437745) * r
      + 3.387132872796366608) / (((((((5226.495278852545925 * r + 28729.085735721942674) * r + 39307.89580009271061) * r
      + 21213.794301586595867) * r + 5394.1960214247511077) * r + 687.1870074920579083) * r + 42.313330701600911252) * r + 1);
  }
  let r = q < 0 ? p : 1 - p;
  r = Math.sqrt(-Math.log(r));
  let val;
  if (r <= 5) {
    r -= 1.6;
    val = (((((((7.7454501427834140764e-4 * r + 0.0227238449892691845833) * r + 0.24178072517745061177) * r
      + 1.27045825245236838258) * r + 3.64784832476320460504) * r + 5.7694972214606914055) * r + 4.6303378461565452959) * r
      + 1.42343711074968357734) / (((((((1.05075007164441684324e-9 * r + 5.475938084995344946e-4) * r
      + 0.0151986665636164571966) * r + 0.14810397642748007459) * r + 0.68976733498510000455) * r + 1.6763848301838038494) * r
      + 2.05319162663775882187) * r + 1);
  } else {
    r -= 5;
    val = (((((((2.01033439929228813265e-7 * r + 2.71155556874348757815e-5) * r + 0.0012426609473880784386) * r
      + 0.026532189526576123093) * r + 0.29656057182850489123) * r + 1.7848265399172913358) * r + 5.4637849111641143699) * r
      + 6.6579046435011037772) / (((((((2.04426310338993978564e-15 * r + 1.4215117583164458887e-7) * r
      + 1.8463183175100546818e-5) * r + 7.868691311456132591e-4) * r + 0.0148753612908506148525) * r
      + 0.13692988092273580531) * r + 0.59983220655588793769) * r + 1);
  }
  return q < 0 ? -val : val;
}

// Student t: two-sided p for |t|, and the quantile (bisection on the CDF).
export const tTwoSided = (t, df) => ibeta(df / (df + t * t), df / 2, 0.5);
export const tCdf = (t, df) => (t >= 0 ? 1 - tTwoSided(t, df) / 2 : tTwoSided(t, df) / 2);
export function tQuantile(p, df) {
  let lo = -1e3, hi = 1e3;
  for (let i = 0; i < 300; i++) { const mid = (lo + hi) / 2; if (tCdf(mid, df) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// --- Shapiro-Wilk: port of R's swilk.c (Royston 1995, Applied Statistics AS R94) --------
const poly = (cc, x) => { let ret = cc[0]; if (cc.length > 1) { let p = x * cc[cc.length - 1]; for (let j = cc.length - 2; j > 0; j--) p = (p + cc[j]) * x; ret += p; } return ret; };
export function shapiroWilk(data) {
  const x = data.filter(Number.isFinite).sort((a, b) => a - b);
  const n = x.length;
  if (n < 3 || n > 5000) throw new RangeError('Shapiro-Wilk needs 3 to 5000 values.');
  const nn2 = Math.floor(n / 2), a = new Array(nn2 + 1), small = 1e-19;
  const g = [-2.273, 0.459], c1 = [0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056],
    c2 = [0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], c3 = [0.544, -0.39978, 0.025054, -6.714e-4],
    c4 = [1.3822, -0.77857, 0.062767, -0.0020322], c5 = [-1.5861, -0.31082, -0.083751, 0.0038915], c6 = [-0.4803, -0.082676, 0.0030302];
  const an = n;
  if (n === 3) a[1] = Math.SQRT1_2;
  else {
    const an25 = an + 0.25;
    let summ2 = 0;
    for (let i = 1; i <= nn2; i++) { a[i] = qnorm((i - 0.375) / an25); summ2 += a[i] * a[i]; }
    summ2 *= 2;
    const ssumm2 = Math.sqrt(summ2), rsn = 1 / Math.sqrt(an), a1 = poly(c1, rsn) - a[1] / ssumm2;
    let i1, fac;
    if (n > 5) {
      i1 = 3;
      const a2 = -a[2] / ssumm2 + poly(c2, rsn);
      fac = Math.sqrt((summ2 - 2 * a[1] * a[1] - 2 * a[2] * a[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2));
      a[2] = a2;
    } else {
      i1 = 2;
      fac = Math.sqrt((summ2 - 2 * a[1] * a[1]) / (1 - 2 * a1 * a1));
    }
    a[1] = a1;
    for (let i = i1; i <= nn2; i++) a[i] /= -fac;
  }
  const range = x[n - 1] - x[0];
  if (range < small) return { W: null, p: null, note: 'all values identical' };
  let xx = x[0] / range, sx = xx, sa = -a[1];
  for (let i = 1, j = n - 1; i < n; j--) {
    const xi = x[i] / range;
    sx += xi;
    i++;
    if (i !== j) sa += Math.sign(i - j) * a[Math.min(i, j)];
    xx = xi;
  }
  sa /= n; sx /= n;
  let ssa = 0, ssx = 0, sax = 0;
  for (let i = 0, j = n - 1; i < n; i++, j--) {
    const asa = i !== j ? Math.sign(i - j) * a[1 + Math.min(i, j)] - sa : -sa;
    const xsx = x[i] / range - sx;
    ssa += asa * asa; ssx += xsx * xsx; sax += asa * xsx;
  }
  const ssassx = Math.sqrt(ssa * ssx);
  const w1 = (ssassx - sax) * (ssassx + sax) / (ssa * ssx);
  const W = 1 - w1;
  if (n === 3) {
    const pi6 = 1.90985931710274, stqr = 1.04719755119660;
    return { W, p: Math.max(0, pi6 * (Math.asin(Math.sqrt(W)) - stqr)) };
  }
  let y = Math.log(w1);
  const lxx = Math.log(an);
  let m, s;
  if (n <= 11) {
    const gamma = poly(g, an);
    if (y >= gamma) return { W, p: 1e-99 };
    y = -Math.log(gamma - y);
    m = poly(c3, an);
    s = Math.exp(poly(c4, an));
  } else {
    m = poly(c5, lxx);
    s = Math.exp(poly(c6, lxx));
  }
  return { W, p: pnormUpper(y, m, s) };
}
export const isNormal = (sw, alpha = 0.05) => sw.p !== null && sw.p >= alpha;

// --- Paired comparison -------------------------------------------------------------
export function pairedT(before, after) {
  const d = after.map((v, i) => v - before[i]);
  const n = d.length, m = mean(d), s = sd(d), se = s / Math.sqrt(n), df = n - 1;
  const t = m / se, tq = tQuantile(0.975, df);
  return { n, df, meanDiff: m, sdDiff: s, t, p: tTwoSided(Math.abs(t), df), ci95: [m - tq * se, m + tq * se], cohensD: m / s };
}

// Average ranks (ties share the mean rank); returns ranks and tie-group sizes.
export function rank(xs) {
  const order = xs.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
  const ranks = new Array(xs.length), ties = [];
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[order[k][1]] = r;
    if (j > i) ties.push(j - i + 1);
    i = j + 1;
  }
  return { ranks, ties };
}

// Wilcoxon signed-rank test, two-sided, as R's wilcox.test(paired = TRUE): zero differences are
// dropped; the exact distribution is used when n < 50 with no ties and no zeros, otherwise the
// normal approximation with tie and continuity correction.
export function wilcoxonSignedRank(before, after) {
  const all = after.map((v, i) => v - before[i]);
  const zeros = all.filter(d => d === 0).length;
  const d = all.filter(d => d !== 0), n = d.length;
  if (!n) return { n: 0, zeros, p: 1, method: 'no non-zero differences' };
  const { ranks, ties } = rank(d.map(Math.abs));
  const Tplus = sum(ranks.filter((_, i) => d[i] > 0)), Tminus = sum(ranks.filter((_, i) => d[i] < 0));
  const result = { n, zeros, Tplus, Tminus, V: Tplus, T: Math.min(Tplus, Tminus), rankBiserial: (Tplus - Tminus) / (Tplus + Tminus) };
  if (n < 50 && !ties.length && !zeros) {
    // Count subsets of {1..n} by rank sum: exact null distribution of V.
    const max = n * (n + 1) / 2, counts = new Array(max + 1).fill(0);
    counts[0] = 1;
    for (let k = 1; k <= n; k++) for (let s = max; s >= k; s--) counts[s] += counts[s - k];
    const total = 2 ** n, cdf = v => sum(counts.slice(0, Math.floor(v) + 1)) / total;
    const p = Math.min(1, 2 * Math.min(cdf(Tplus), 1 - cdf(Tplus - 1)));
    return { ...result, method: 'exact', p };
  }
  const z0 = Tplus - n * (n + 1) / 4;
  const sigma = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24 - sum(ties.map(t => t ** 3 - t)) / 48);
  const z = (z0 - Math.sign(z0) * 0.5) / sigma;
  return { ...result, method: 'normal approximation (tie and continuity correction)', z, p: Math.min(1, 2 * Math.min(pnorm(z), pnormUpper(z))) };
}

// --- Correlation ---------------------------------------------------------------------
export function pearson(x, y) {
  const n = x.length, mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  const r = sxy / Math.sqrt(sxx * syy), df = n - 2;
  const t = r * Math.sqrt(df / (1 - r * r));
  return { n, r, t, df, p: Math.abs(r) >= 1 ? 0 : tTwoSided(Math.abs(t), df) };
}
export function spearman(x, y) {
  const { r, t, df, p, n } = pearson(rank(x).ranks, rank(y).ranks);
  return { n, rho: r, t, df, p };
}

// --- Reliability -----------------------------------------------------------------------
// Cronbach's alpha with population variances; on 0/1 items this is exactly KR-20.
export function cronbachAlpha(rows) {
  const k = rows[0].length;
  const items = Array.from({ length: k }, (_, j) => rows.map(r => r[j]));
  const totals = rows.map(r => sum(r));
  const vt = variance(totals, 0);
  if (!vt) return null;
  return (k / (k - 1)) * (1 - sum(items.map(c => variance(c, 0))) / vt);
}
export function kr20(rows) {
  const k = rows[0].length, totals = rows.map(r => sum(r)), vt = variance(totals, 0);
  if (!vt) return null;
  const pq = Array.from({ length: k }, (_, j) => { const p = mean(rows.map(r => r[j])); return p * (1 - p); });
  return (k / (k - 1)) * (1 - sum(pq) / vt);
}

// Shrout & Fleiss intraclass correlations from an n subjects x k raters matrix.
export function icc(matrix) {
  const n = matrix.length, k = matrix[0].length, all = matrix.flat(), gm = mean(all);
  const rowMeans = matrix.map(r => mean(r)), colMeans = Array.from({ length: k }, (_, j) => mean(matrix.map(r => r[j])));
  const ssr = k * sum(rowMeans.map(m => (m - gm) ** 2)), ssc = n * sum(colMeans.map(m => (m - gm) ** 2));
  const sst = sum(all.map(v => (v - gm) ** 2)), sse = sst - ssr - ssc;
  const msr = ssr / (n - 1), msc = ssc / (k - 1), mse = sse / ((n - 1) * (k - 1));
  return {
    n, k, msr, msc, mse,
    icc2_1: (msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n),
    icc2_k: (msr - mse) / (msr + (msc - mse) / n),
    icc3_1: (msr - mse) / (msr + (k - 1) * mse),
  };
}

// --- Labels used in the manuscript -----------------------------------------------------
export function cohensDLabel(d) {
  const a = Math.abs(d);
  return a >= 0.8 ? 'large' : a >= 0.5 ? 'medium' : a >= 0.2 ? 'small' : 'negligible';
}
export const hakeLabel = g => (g === null ? null : g >= 0.7 ? 'high' : g >= 0.3 ? 'medium' : 'low');
export const hake = (prePct, postPct) => (prePct >= 100 ? null : (postPct - prePct) / (100 - prePct));
export const reliabilityLabel = v => (v === null ? null : v >= 0.8 ? 'good' : v >= 0.7 ? 'acceptable' : 'below 0.70');
