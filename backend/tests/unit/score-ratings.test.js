import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRatings, scoreRatings, resultsMarkdown } from '../../src/analysis/score-ratings.js';

// A small fake packet key: two AI explanations, one fallback, two AI exercises.
const KEY = { sampleId: 'fake', rubricVersion: 'aoqs-rubric-v1', items: {
  F01: { kind: 'explanation', source: 'ai' }, F02: { kind: 'explanation', source: 'fallback' },
  F03: { kind: 'explanation', source: 'ai' }, X01: { kind: 'exercise', source: 'ai' }, X02: { kind: 'exercise', source: 'ai' } } };
const RATERS = ['R1', 'R2', 'R3', 'R4', 'R5'];
const FIVE = { expectedRaters: 5 };   // the multi-rater cases (kappa); the adopted design has one rater
const header = 'rater,item,clarity,accuracy,relevance,variety';
// score(rater, item, criterion) -> 1..5
const sheet = (score, raters = RATERS) => ({ name: 'all.csv', text: [header, ...raters.flatMap(r => Object.entries(KEY.items).map(([item, spec]) =>
  [r, item, ...['clarity', 'accuracy', 'relevance', 'variety'].map(c => (spec.kind === 'explanation' && c === 'variety' ? 'NA' : score(r, item, c)))].join(',')))].join('\n') });

test('valid fake ratings score into AOQS, groups and kappa; the fallback never enters the AOQS', () => {
  // AI items all 5 except accuracy 4 on F03; the fallback all 2.
  const result = scoreRatings(parseRatings([sheet((r, item, c) => (item === 'F02' ? 2 : item === 'F03' && c === 'accuracy' ? 4 : 5))], KEY, FIVE), KEY);
  // AI ratings: explanations 2 items x 3 criteria x 5 raters = 30, exercises 2 x 4 x 5 = 40; 5 of them are 4.
  assert.equal(result.aoqs.n, 70);
  assert.equal(result.aoqs.mean, Math.round(((70 * 5 - 5) / 70) * 100) / 100);
  assert.equal(result.aiCriteria.accuracy.n, 20);
  assert.equal(result.aiCriteria.accuracy.mean, 4.75);
  assert.equal(result.aiCriteria.variety.n, 10);
  assert.equal(result.groups.fallbackExplanations.overall.mean, 2);
  assert.equal(result.groups.fallbackExplanations.criteria.variety, undefined);
  assert.deepEqual(result.verdict, { accepted: true, criteriaBelowThreshold: [], note: 'Every criterion and the overall AOQS reach 4.00.' });
  assert.deepEqual(result.distribution, { 1: 0, 2: 0, 3: 0, 4: 5, 5: 65 });
  // Every rater gave identical ratings, so agreement is perfect wherever ratings vary.
  assert.equal(result.agreement.aiOverall.kappa, 1);
  assert.equal(result.agreement.aiByCriterion.clarity.kappa, null); // all 5s: undefined
  assert.match(resultsMarkdown(result), /Verdict: ACCEPTED/);
});

test('a criterion below 4.00 rejects the sample and names it', () => {
  const result = scoreRatings(parseRatings([sheet((r, item, c) => (c === 'relevance' ? 3 : 5))], KEY, FIVE), KEY);
  assert.equal(result.verdict.accepted, false);
  assert.deepEqual(result.verdict.criteriaBelowThreshold, ['relevance']);
  assert.match(result.verdict.note, /revise the corresponding prompt template/);
  assert.match(resultsMarkdown(result), /NOT ACCEPTED/);
});

test('disagreeing raters lower kappa', () => {
  const result = scoreRatings(parseRatings([sheet((r, item, c) => ((r.charCodeAt(1) + item.charCodeAt(2) + c.length) % 5) + 1)], KEY, FIVE), KEY);
  assert.ok(result.agreement.aiOverall.kappa < 0.61);
  assert.equal(result.agreement.aiOverall.substantial, false);
});

test('ratings split across one sheet per rater combine', () => {
  const perRater = RATERS.map(r => ({ ...sheet(() => 5, [r]), name: `${r}.csv` }));
  assert.equal(parseRatings(perRater, KEY, FIVE).ratings.length, 25);
});

test('invalid or incomplete ratings are refused with every problem listed', () => {
  const bad = { name: 'bad.csv', text: [header,
    'R1,F01,5,5,5,NA', 'R1,F01,5,5,5,NA',    // duplicate
    'R1,F02,6,5,5,NA',                       // out of range
    'R1,F03,5,5,5,4',                        // variety on an explanation
    'R1,X01,5,5,,5',                         // blank applicable criterion
    'R1,Z99,5,5,5,5',                        // unknown item
    ',X02,5,5,5,5',                          // no rater code
  ].join('\n') };
  const error = (() => { try { parseRatings([bad], KEY, FIVE); } catch (e) { return e; } })();
  const text = error.problems.join('\n');
  for (const expected of [/rated F01 more than once/, /clarity for F02 must be 1-5, got "6"/, /variety does not apply to F03/,
    /relevance for X01 must be 1-5/, /unknown item Z99/, /missing rater code/, /Expected 5 raters, found 1/, /R1 did not rate 1 item\(s\): X02/]) {
    assert.match(text, expected);
  }
  assert.throws(() => parseRatings([{ name: 'h.csv', text: 'rater,item,clarity\nR1,F01,5' }], KEY), /header must be/);
  assert.throws(() => parseRatings([sheet(() => 5, RATERS.slice(0, 4))], KEY, FIVE), /Expected 5 raters, found 4/);
  assert.throws(() => parseRatings([sheet(() => 5, RATERS.slice(0, 2))], KEY), /Expected 1 raters, found 2/);   // default: one rater
  assert.equal(parseRatings([sheet(() => 5, RATERS.slice(0, 4))], KEY, { expectedRaters: 4 }).raters.length, 4);
});

test('the adviser alone (the adopted design): scores and verdict without an agreement statistic', () => {
  const result = scoreRatings(parseRatings([sheet((r, item) => (item === 'F02' ? 3 : 5), ['R1'])], KEY), KEY);
  assert.equal(result.raters, 1);
  assert.deepEqual(result.agreement, { applicable: false, note: "One rater: inter-rater agreement (Fleiss' kappa) does not apply." });
  assert.equal(result.aoqs.mean, 5);
  assert.equal(result.verdict.accepted, true);
  const md = resultsMarkdown(result);
  assert.match(md, /1 rater\. /);
  assert.match(md, /does not apply/);
  assert.doesNotMatch(md, /\| Kappa \|/);
});

test('a sample of AI explanations only (no exercises, no fallback) is judged on Clarity, Accuracy and Relevance only', () => {
  const key = { sampleId: 'explanations-only', rubricVersion: 'aoqs-rubric-v1', items: { E01: { kind: 'explanation', source: 'ai' }, E02: { kind: 'explanation', source: 'ai' } } };
  const sheet = ['rater,item,clarity,accuracy,relevance,variety', 'R1,E01,4,5,4,NA', 'R1,E02,5,4,4,NA'].join(String.fromCharCode(10));
  const result = scoreRatings(parseRatings([{ name: 'R1.csv', text: sheet }], key), key);
  assert.deepEqual(Object.keys(result.aiCriteria), ['clarity', 'accuracy', 'relevance']);
  assert.equal(result.verdict.accepted, true);
  const md = resultsMarkdown(result);
  assert.ok(!md.includes('AI exercises (0 items)') && !md.includes('(0 items)'));
});
