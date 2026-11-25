import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeStudy, CONNECTIVES } from '../../src/analysis/study-analysis.js';
import { parseCsv } from '../../src/analysis/csv.js';
import { toCsv } from '../../src/analysis/remediation-export.js';

const close = (actual, expected, digits = 4) =>
  assert.ok(Math.abs(actual - expected) < 10 ** -digits, `${actual} != ${expected}`);

// A 25-item form: five items per connective; `correct` gives how many of each five are right.
function form(pseudonym, kind, correct, testSetId = `${kind}-v2`) {
  return CONNECTIVES.flatMap((connective, c) => Array.from({ length: 5 }, (_, i) => ({
    pseudonym, kind, testSetId, position: c * 5 + i + 1, connective, isCorrect: i < correct[c] })));
}
// The ordered-choice CTA: 12 answers (3 tasks x 4 criteria), each the chosen option's level.
const CRITERIA = ['logicalAccuracy', 'reasoningExplanation', 'connectiveApplication', 'transferToCodeContext'];
const ctaRows = (pseudonym, level, { count = 12, position = i => (i % 4) + 1, seconds = () => 20 } = {}) =>
  Array.from({ length: count }, (_, i) => ({ pseudonym, attempt: `C-${pseudonym}`, instrumentId: 'cta-oc', reviewStatus: 'author-reviewed',
    task: Math.floor(i / 4) + 1, questionId: `t${Math.floor(i / 4) + 1}-q${i % 4}`, criterion: CRITERIA[i % 4], optionId: `o${i}`,
    level: typeof level === 'function' ? level(i) : level, displayedPosition: position(i), seconds: seconds(i) }));

function fixture() {
  const students = [
    { pseudonym: 'S-p1', testAccount: false, sessionMinutes: 150, practiceAttempts: 60, distinctExercises: 40 },
    { pseudonym: 'S-p2', testAccount: 'false', sessionMinutes: 170, practiceAttempts: 80, distinctExercises: 50 },
    { pseudonym: 'S-p3', testAccount: '', sessionMinutes: 160, practiceAttempts: 70, distinctExercises: 45 },
    { pseudonym: 'S-p4', testAccount: false, sessionMinutes: 140, practiceAttempts: 50, distinctExercises: 30 },
    { pseudonym: 'S-t1', testAccount: 'true', sessionMinutes: 5, practiceAttempts: 999, distinctExercises: 999 },
  ];
  const testItems = [
    ...form('S-p1', 'pretest', [2, 2, 2, 2, 2]), ...form('S-p1', 'posttest', [3, 3, 3, 3, 3]),
    ...form('S-p2', 'pretest', [3, 3, 3, 3, 3]), ...form('S-p2', 'posttest', [4, 4, 4, 4, 4]),
    ...form('S-p2', 'pretest', [2, 2, 0, 0, 0], 'pretest-v1').slice(0, 10),       // an older 10-item form
    ...form('S-p3', 'pretest', [1, 1, 1, 1, 1]), ...form('S-p3', 'posttest', [2, 2, 2, 2, 3]),
    ...form('S-p4', 'pretest', [2, 2, 2, 2, 2]),                                   // left before the post-test
    ...form('S-t1', 'pretest', [5, 5, 5, 5, 5]), ...form('S-t1', 'posttest', [5, 5, 5, 5, 5]),
  ];
  const ctaResponses = [
    ...ctaRows('S-p1', 2),                                       // raw 24 -> 33.33%, Minimal
    ...ctaRows('S-p2', 3, { position: () => 1 }),                // raw 36 -> 66.67%, Partial; same displayed position on all 12 -> flagged
    ...ctaRows('S-p3', 4, { seconds: i => (i < 4 ? 2 : 20) }),   // raw 48 -> 100%, High Transfer; 8 of 12 at 5 s or more -> RTE 0.67, flagged
    ...ctaRows('S-p4', 3, { count: 11 }),                        // incomplete
    ...ctaRows('S-t1', 4),                                       // a test account: excluded
  ];
  const violations = [
    { pseudonym: 'S-p1', violationIdentifier: 'IMP_COUNTEREXAMPLE_ACCEPTED', connective: 'implication', count: 3 },
    { pseudonym: 'S-p1', violationIdentifier: 'NEG_TRUE_NOT_INVERTED', connective: 'negation', count: 4 },
    { pseudonym: 'S-p2', violationIdentifier: 'IMP_COUNTEREXAMPLE_ACCEPTED', connective: 'implication', count: 1 },
    { pseudonym: 'S-t1', violationIdentifier: 'IFF_MATCH_REJECTED', connective: 'biconditional', count: 10 },
  ];
  const episodes = [
    { pseudonym: 'S-p1', violationIdentifier: 'IMP_COUNTEREXAMPLE_ACCEPTED', status: 'resolved', attemptsToResolve: 4 },
    { pseudonym: 'S-p2', violationIdentifier: 'IMP_COUNTEREXAMPLE_ACCEPTED', status: 'needs-support', attemptsToResolve: '' },
    { pseudonym: 'S-t1', violationIdentifier: 'IMP_COUNTEREXAMPLE_ACCEPTED', status: 'resolved', attemptsToResolve: 1 },
  ];
  return { students, testItems, ctaResponses, violations, episodes };
}

test('exclusions, form selection and attrition', () => {
  const { sample, reliability } = analyzeStudy(fixture());
  assert.equal(sample.accountsInExport, 5);
  assert.equal(sample.testAccountsExcluded, 1);
  assert.equal(sample.analysed, 4);
  assert.equal(sample.withPretest, 4);
  assert.equal(sample.withPosttest, 3);
  assert.equal(sample.paired, 3);
  assert.equal(sample.withCTA, 3);
  assert.equal(sample.completeDatasets, 3);
  assert.equal(sample.otherForms, 1, 'the 10-item form is set aside, not scored');
  // The form size is read from the data: the set most analysed students took.
  assert.deepEqual(sample.forms.pretest, { testSetId: 'pretest-v2', items: 25,
    perOperation: { negation: 5, conjunction: 5, disjunction: 5, implication: 5, biconditional: 5 }, perLevel: null });   // no level column here
  assert.deepEqual(sample.missing, [{ pseudonym: 'S-p4', missing: ['post-test', 'CTA incomplete'] }]);
  assert.deepEqual(reliability.map(r => [r.form, r.n]), [['pretest', 4], ['posttest', 3]]);
});

test('per level (descriptive): correct answers and percentages per level beside the totals, levels read from the data', () => {
  // The first item of each connective is Level 3 (5 items), the rest Level 2 (20 items). An item i
  // of a connective is correct when i < correct[c], so every participant here gets all Level 3 right.
  const input = fixture();
  input.testItems = input.testItems.map(r => ({ ...r, level: (r.position - 1) % 5 === 0 ? 3 : 2 }));
  const { sample, perLevel, excludingFlagged } = analyzeStudy(input);
  assert.deepEqual(sample.forms.pretest.perLevel, { 2: 20, 3: 5 });
  assert.deepEqual(perLevel.map(l => [l.level, l.items, l.descriptiveOnly]), [[2, 20, true], [3, 5, true]]);
  // Paired: S-p1, S-p2, S-p3. Level 2 correct pre 5, 10, 0; post 10, 15, 6. Level 3: 5 of 5 throughout.
  close(perLevel[0].preCorrect.mean, 5); close(perLevel[0].postCorrect.mean, 31 / 3);
  close(perLevel[0].pre.mean, 25); close(perLevel[0].gain.mean, (25 + 25 + 30) / 3);
  close(perLevel[1].preCorrect.mean, 5); close(perLevel[1].post.mean, 100); close(perLevel[1].gain.mean, 0);
  assert.ok(Array.isArray(excludingFlagged.perLevel));
});

test('pre/post scores, Hake gain and per-connective scores', () => {
  const { prePost, perConnective } = analyzeStudy(fixture());
  // pre 40, 60, 20; post 60, 80, 44 (the test account's 100/100 is excluded).
  close(prePost.pre.mean, 40);
  close(prePost.post.mean, 184 / 3);
  close(prePost.gain.mean, 64 / 3);
  close(prePost.hake.classAverage, (184 / 3 - 40) / 60);
  close(prePost.hake.meanIndividual, (1 / 3 + 0.5 + 0.3) / 3);
  assert.equal(prePost.hake.excludedPre100, 0);
  const bicond = perConnective.find(c => c.connective === 'biconditional');
  assert.equal(bicond.items, 5);
  assert.equal(bicond.descriptiveOnly, true);
  for (const key of ['tTest', 'wilcoxon', 'normality', 'test']) assert.equal(bicond[key], undefined, `no per-connective ${key}`);
  close(bicond.pre.mean, 40);
  close(bicond.post.mean, 200 / 3);
  // Gains 20, 20, 24: three values, two tied, so Shapiro-Wilk rejects and Wilcoxon is used.
  assert.equal(prePost.test, 'Wilcoxon signed-rank');
});

test('CTA (ordered choice): scored from the chosen levels; alpha over 12 items; effort flags; reported without flagged', () => {
  const { cta } = analyzeStudy(fixture());
  assert.equal(cta.n, 3);
  assert.equal(cta.incomplete, 1);
  assert.deepEqual(cta.byReviewStatus, { 'author-reviewed': 3 });
  close(cta.percentage.mean, (100 / 3 + 200 / 3 + 100) / 3);
  assert.deepEqual(cta.bands, { 'High Transfer': 1, Moderate: 0, Partial: 1, Minimal: 1 });
  assert.equal(cta.icc, undefined, 'no raters, no ICC');
  assert.deepEqual([cta.alpha.k, cta.alpha.n], [12, 3]);
  close(cta.alpha.alpha, 1);   // every item ranks the three students identically
  const reasons = Object.fromEntries(cta.effort.perStudent.map(e => [e.pseudonym, e.reasons]));
  assert.deepEqual(reasons, { 'S-p1': [], 'S-p2': ['CTA: same displayed position on all 12 questions'], 'S-p3': ['CTA RTE < 0.90'] });
  close(cta.effort.perStudent.find(e => e.pseudonym === 'S-p3').rte, 8 / 12);
  assert.deepEqual(cta.effort.flagged.sort(), ['S-p2', 'S-p3']);
  assert.deepEqual([cta.excludingFlagged.flagged, cta.excludingFlagged.n], [2, 1]);
  assert.deepEqual(cta.excludingFlagged.bands, { 'High Transfer': 0, Moderate: 0, Partial: 0, Minimal: 1 });
});

test('error log counts only analysed participants', () => {
  const { errorLog } = analyzeStudy(fixture());
  assert.equal(errorLog.totalViolations, 8);
  const imp = errorLog.perMisconception.find(m => m.violationIdentifier === 'IMP_COUNTEREXAMPLE_ACCEPTED');
  assert.equal(imp.frequency, 4);
  close(imp.percentage, 50);
  assert.deepEqual(errorLog.perConnective.map(c => c.frequency), [4, 0, 0, 4, 0]);
  close(errorLog.timeOnTaskMinutes.mean, 155);
  close(errorLog.practiceAttempts.mean, 65);
  assert.deepEqual(errorLog.episodes.map(e => [e.violationIdentifier, e.opened, e.resolved, e.needsSupport, e.medianAttemptsToResolve]),
    [['IMP_COUNTEREXAMPLE_ACCEPTED', 2, 1, 1, 4]]);
});

test('questionnaires: weighted means per item, sub-characteristic and dimension; alpha from the study sample', () => {
  const questionnaire = parseCsv(toCsv([
    { respondent: 's1', form: 'student', A1: 5, A2: 4 },
    { respondent: 's2', form: 'student', A1: 4, A2: 4 },
    { respondent: 's3', form: 'student', A1: 3, A2: 3 },
    { respondent: 's4', form: 'student', A1: 4, A2: '' },
    { respondent: 'e1', form: 'expert', B1: 3, B2: 4 },
  ]));
  const questionnaireMap = [
    { item: 'A1', subcharacteristic: 'Sub one', dimension: 'Dim' },
    { item: 'A2', subcharacteristic: 'Sub two', dimension: 'Dim' },
    { item: 'B1', subcharacteristic: 'Sub one', dimension: 'Dim' },
  ];
  const { questionnaires: q } = analyzeStudy({ ...fixture(), questionnaire, questionnaireMap });
  const student = q.byForm.student, expert = q.byForm.expert;
  assert.equal(student.respondents, 4);
  assert.deepEqual(student.items.map(i => [i.item, i.n, i.mean, i.verbal]), [['A1', 4, 4, 'Agree'], ['A2', 3, 3.67, 'Agree']]);
  assert.deepEqual(student.dimensions.map(d => [d.dimension, d.nResponses, d.mean, d.qualitative]), [['Dim', 7, 3.86, 'Acceptable']]);
  assert.deepEqual(expert.items.map(i => [i.item, i.mean]), [['B1', 3], ['B2', 4]]);
  assert.deepEqual(expert.unmappedItems, ['B2']);
  assert.deepEqual(expert.dimensions.map(d => [d.dimension, d.mean, d.verbal]), [['Dim', 3, 'Moderately Agree']]);
  // Alpha from the study respondents (no pilot): complete student responses s1-s3 (s4 incomplete).
  const studentAlpha = q.reliability.find(r => r.form === 'student');
  assert.deepEqual([studentAlpha.dimension, studentAlpha.items, studentAlpha.respondents, studentAlpha.excludedIncomplete], ['Dim', 2, 3, 1]);
  close(studentAlpha.alpha, 6 / 7);
  // The expert questionnaire is reported with weighted means only: no alpha.
  assert.deepEqual(q.reliability.map(r => r.form), ['student']);
  assert.match(q.reliabilityScope, /student questionnaire only/);
});

test('AI output quality: per-criterion means, AOQS, fallback comparison, one rater', () => {
  const aiRatings = [
    { round: 'r1', item: 'F1', kind: 'explanation', source: 'ai', clarity: '4', accuracy: '5', relevance: '4', variety: 'NA' },
    { round: 'r1', item: 'X1', kind: 'exercise', source: 'ai', clarity: '4', accuracy: '5', relevance: '4', variety: '3' },
    { round: 'r1', item: 'F2', kind: 'explanation', source: 'fallback', clarity: '2', accuracy: '2', relevance: '2', variety: 'NA' },
  ];
  const { aiOutputQuality: ai } = analyzeStudy({ ...fixture(), aiRatings });
  assert.equal(ai.raters, 1);
  const [round] = ai.byRound;
  assert.equal(round.aiOutputs, 2);
  assert.equal(round.fallbackItems, 1);
  assert.equal(round.criteria.variety.n, 1);
  close(round.aoqs.mean, 29 / 7);
  assert.equal(round.aoqs.meetsThreshold, true);
  assert.equal(round.accepted, false, 'every criterion must also reach 4.00');
  assert.deepEqual(round.criteriaBelowThreshold, ['variety']);
  assert.equal(round.fallbackComparison.clarity.mean, 2);
});

test('effort screening: rule-based thresholds (3 s + 1 s per step), flagged participants, and pre/post repeated without them', () => {
  const base = fixture();
  // Item 1 has two intermediate steps (threshold 5 s); the others none (3 s).
  const testItems = base.testItems.map(t => ({ ...t, steps: Number(t.position) === 1 ? 2 : 0 }));
  const time = (pseudonym, kind, ms) => Array.from({ length: 25 }, (_, i) => ({ pseudonym, kind, testSetId: kind + '-v2', position: i + 1, activeMs: ms(i + 1) }));
  const timings = [
    ...time('S-p1', 'posttest', p => (p === 1 ? 4500 : p <= 3 ? 2000 : 10000)),   // 22 of 25 = 0.88 -> flagged
    ...time('S-p3', 'pretest', () => 10000), ...time('S-p3', 'posttest', p => (p === 1 ? 5000 : 10000)),   // all at or above
    ...time('S-t1', 'posttest', () => 100),                                       // a test account: ignored
  ];
  const testFlags = [{ pseudonym: 'S-p2', kind: 'pretest', testSetId: 'pretest-v2', items: 25, allSame: 'true', alternating: 'false' }];
  const r = analyzeStudy({ ...base, testItems, timings, testFlags });
  assert.equal(r.sample.analysed, 4);
  assert.equal(r.sample.pilotAccountsExcluded, undefined, 'no pilot group');
  assert.deepEqual([r.effort.baseMs, r.effort.perStepMs, r.effort.flagBelow], [3000, 1000, 0.9]);
  assert.equal(r.effort.thresholds.find(t => t.kind === 'posttest' && t.position === 1).thresholdMs, 5000);
  assert.equal(r.effort.thresholds.find(t => t.kind === 'posttest' && t.position === 2).thresholdMs, 3000);
  const p1 = r.effort.perStudent.find(e => e.pseudonym === 'S-p1');
  assert.deepEqual([p1.posttest.timedItems, p1.posttest.solutionBehaviour, p1.posttest.flagged], [25, 22, true]);
  assert.deepEqual(p1.reasons, ['posttest RTE < 0.90']);
  assert.deepEqual(r.effort.perStudent.find(e => e.pseudonym === 'S-p2').reasons, ['pretest all answers the same']);
  assert.equal(r.effort.perStudent.find(e => e.pseudonym === 'S-p3').flagged, false);
  assert.deepEqual(r.effort.flagged.sort(), ['S-p1', 'S-p2']);
  // All participants: 3 paired (pre 40, 60, 20). Excluding flagged: S-p3 only.
  assert.equal(r.prePost.n, 3);
  assert.deepEqual([r.excludingFlagged.flagged, r.excludingFlagged.paired], [2, 1]);
  close(r.excludingFlagged.prePost.pre.mean, 20);
  close(r.excludingFlagged.prePost.post.mean, 44);
  assert.equal(r.excludingFlagged.reliability[0].n, 2, 'KR-20 without flagged: S-p3 and S-p4 took the pre-test');
});
