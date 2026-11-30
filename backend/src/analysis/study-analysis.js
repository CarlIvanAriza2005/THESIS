// Chapter 4 analysis (manuscript 3.8.3). Pure: takes parsed inputs, returns every number.
// No database, no file I/O; scripts/analyze-study.js reads the files and writes the report.
import * as S from './stats.js';
import { interpretMean, round2 } from './rating-rubric.js';
import { summarizeCTA } from '../domain/cta/rubric.js';
import { VIOLATION_IDENTIFIERS } from '../domain/diagnostics/rule-violation-identifier.js';
import { itemThresholds, responseTimeEffort, RTE_BASE_MS, RTE_PER_STEP_MS, RTE_FLAG_BELOW } from './effort.js';

export const CONNECTIVES = Object.freeze(['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
export const CTA_BANDS = Object.freeze(['High Transfer', 'Moderate', 'Partial', 'Minimal']);
const PREFIX_CONNECTIVE = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };

const bool = v => v === true || v === 'true';
const num = v => (v === '' || v === null || v === undefined || v === 'NA' ? null : Number(v));
const pct = (correct, total) => correct / total * 100;
function normality(xs) {
  if (xs.length < 3) return { n: xs.length, W: null, p: null, normal: false, note: 'fewer than 3 values' };
  const r = S.shapiroWilk(xs);
  return { n: xs.length, W: r.W, p: r.p, normal: S.isNormal(r), ...(r.note ? { note: r.note } : {}) };
}

// Rule 2/4: paired comparison; the test follows the normality of the gains.
export function pairedComparison(pre, post) {
  const gains = post.map((v, i) => v - pre[i]);
  const norm = { pre: normality(pre), post: normality(post), gain: normality(gains) };
  const t = gains.length >= 2 ? S.pairedT(pre, post) : null;
  const w = S.wilcoxonSignedRank(pre, post);
  return {
    n: gains.length, pre: S.describe(pre), post: S.describe(post), gain: S.describe(gains), normality: norm,
    test: norm.gain.normal ? 'paired t-test' : 'Wilcoxon signed-rank',
    tTest: t && { ...t, dLabel: S.cohensDLabel(t.cohensD) }, wilcoxon: w,
    ci95MeanGain: t?.ci95 ?? null,
  };
}
// Rule 3: Hake's normalized gain.
export function hakeGain(prePct, postPct) {
  const classG = S.hake(S.mean(prePct), S.mean(postPct));
  const individual = prePct.map((p, i) => S.hake(p, postPct[i])).filter(g => g !== null);
  const meanIndividual = individual.length ? S.mean(individual) : null;
  return { classAverage: classG, classAverageLabel: S.hakeLabel(classG), meanIndividual,
    meanIndividualLabel: S.hakeLabel(meanIndividual), nIndividual: individual.length, excludedPre100: prePct.length - individual.length };
}

// Rule 11 support: the study form of each kind is the test set most analysed students took
// (ties: the later set ID); its item count and items per operation are read from the data,
// never hard-coded (v5: 15 items, 3 per operation; 10 at Level 2 and 5 at Level 3). Sessions
// on any other set are counted in otherForms and not analysed. Items per level come from the
// export's level column; an export without it gives no per-level results.
// convertOtherVersions (author decision 2026-11-29, adviser-approved): a participant with no
// session on the study form of a kind is analysed on their latest session of that kind on another
// version (e.g. pretest-v5, 15 items), as a percentage, i.e. converted to the study form's length
// by proportion. Those sessions are listed in `converted` and left out of per-level results and
// KR-20 (both need the study form's exact items). Off by default.
function forms(testItems, included, { convertOtherVersions = false } = {}) {
  const sets = new Map();
  for (const r of testItems) {
    if (!included.has(r.pseudonym)) continue;
    const key = `${r.pseudonym}|${r.kind}|${r.testSetId}`;
    if (!sets.has(key)) sets.set(key, { pseudonym: r.pseudonym, kind: r.kind, testSetId: r.testSetId, items: [] });
    const level = r.level === undefined || r.level === null || r.level === '' ? null : Number(r.level);
    sets.get(key).items.push({ position: Number(r.position), connective: r.connective, level, correct: bool(r.isCorrect) ? 1 : 0 });
  }
  const out = { pretest: new Map(), posttest: new Map() }, otherForms = [], info = { pretest: null, posttest: null };
  const converted = { pretest: new Set(), posttest: new Set() };
  const byVersion = (a, b) => a.testSetId.localeCompare(b.testSetId, 'en', { numeric: true });
  for (const kind of ['pretest', 'posttest']) {
    let mine = [...sets.values()].filter(s => s.kind === kind);
    // With convertOtherVersions, the pre-test is the student's first one (author decision
    // 2026-11-29): a pre-test on a newer version taken later, after the intervention, is not a
    // pre-test; it is listed in otherForms. Without it (study forms only) this does not apply.
    if (kind === 'pretest' && convertOtherVersions) {
      const first = new Map();
      for (const s of [...mine].sort(byVersion)) if (!first.has(s.pseudonym)) first.set(s.pseudonym, s);
      for (const s of mine) if (first.get(s.pseudonym) !== s) otherForms.push({ pseudonym: s.pseudonym, kind, testSetId: s.testSetId, items: s.items.length, laterPretest: true });
      mine = [...first.values()];
    }
    for (const s of mine) s.items.sort((a, b) => a.position - b.position);
    const tally = new Map();
    for (const s of mine) tally.set(s.testSetId, (tally.get(s.testSetId) ?? 0) + 1);
    const [main] = [...tally.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0] ?? [null];
    const sample = mine.find(s => s.testSetId === main);
    if (sample) info[kind] = { testSetId: main, items: sample.items.length,
      perOperation: Object.fromEntries(CONNECTIVES.map(c => [c, sample.items.filter(i => i.connective === c).length])),
      perLevel: sample.items.every(i => Number.isInteger(i.level))
        ? Object.fromEntries([...new Set(sample.items.map(i => i.level))].sort().map(l => [l, sample.items.filter(i => i.level === l).length])) : null };
    for (const s of mine) {
      if (s.testSetId === main && s.items.length === info[kind].items) out[kind].set(s.pseudonym, s);
    }
    const latestFirst = [...mine].sort((a, b) => b.testSetId.localeCompare(a.testSetId, 'en', { numeric: true }));
    for (const s of latestFirst) {
      if (out[kind].get(s.pseudonym) === s) continue;
      if (convertOtherVersions && !out[kind].has(s.pseudonym)) { out[kind].set(s.pseudonym, s); converted[kind].add(s.pseudonym); continue; }
      otherForms.push({ pseudonym: s.pseudonym, kind, testSetId: s.testSetId, items: s.items.length });
    }
  }
  for (const s of sets.values()) if (!out[s.kind]) otherForms.push({ pseudonym: s.pseudonym, kind: s.kind, testSetId: s.testSetId, items: s.items.length });
  return { ...out, otherForms, info, converted };
}

// Rule 6: CTA as ordered multiple choice, scored automatically (author decision 2026-11-25).
// Per submitted attempt, the chosen options' levels are the four criterion scores of each task, and
// summarizeCTA (the rubric code the system uses) gives raw 12-48, CTA% and the band. Reliability:
// Cronbach's alpha over the 12 items (no raters, so no ICC). Effort: a response under 5 seconds
// is a rapid guess; a student is flagged when CTA RTE < 0.90 or they chose the same displayed
// position on all 12 questions.
export const CTA_RAPID_SECONDS = 5;
function ctaScores(rows, included) {
  const byAttempt = new Map();
  for (const r of rows) {
    if (!included.has(r.pseudonym) || !r.attempt) continue;
    if (!byAttempt.has(r.attempt)) byAttempt.set(r.attempt, { pseudonym: r.pseudonym, reviewStatus: r.reviewStatus, answers: [] });
    byAttempt.get(r.attempt).answers.push({ task: Number(r.task), questionId: r.questionId, criterion: r.criterion, level: num(r.level),
      position: num(r.displayedPosition), seconds: num(r.seconds) });
  }
  const questionIds = [...new Set(rows.map(r => r.questionId))].filter(Boolean).sort();
  const perStudent = new Map(), incomplete = new Set(), byReviewStatus = {}, items = [], effort = [];
  for (const [attempt, a] of byAttempt) {
    if (perStudent.has(a.pseudonym)) continue;
    let summary = null;
    try { summary = summarizeCTA([1, 2, 3].map(t => ({ taskType: t, scores: Object.fromEntries(a.answers.filter(x => x.task === t).map(x => [x.criterion, x.level])) }))); } catch { summary = null; }
    if (!summary || summary.status !== 'complete' || a.answers.length !== 12) { incomplete.add(a.pseudonym); continue; }
    byReviewStatus[a.reviewStatus] = (byReviewStatus[a.reviewStatus] ?? 0) + 1;
    perStudent.set(a.pseudonym, { attempt, raw: summary.total, percentage: summary.percentage, band: summary.classification });
    items.push(questionIds.map(q => a.answers.find(x => x.questionId === q)?.level ?? null));
    const timed = a.answers.filter(x => x.seconds !== null), solution = timed.filter(x => x.seconds >= CTA_RAPID_SECONDS).length;
    const rte = timed.length ? solution / timed.length : null;
    const samePosition = a.answers.every(x => x.position !== null && x.position === a.answers[0].position);
    const reasons = [];
    if (rte !== null && rte < RTE_FLAG_BELOW) reasons.push(`CTA RTE < ${RTE_FLAG_BELOW.toFixed(2)}`);
    if (samePosition) reasons.push('CTA: same displayed position on all 12 questions');
    effort.push({ pseudonym: a.pseudonym, timedItems: timed.length, solutionBehaviour: solution, rte, samePosition, flagged: reasons.length > 0, reasons });
  }
  const complete = items.filter(row => row.every(v => v !== null));
  const value = complete.length >= 2 && questionIds.length >= 2 ? S.cronbachAlpha(complete) : null;
  return { perStudent, incomplete, byReviewStatus, effort,
    alpha: { k: questionIds.length, n: complete.length, alpha: value, interpretation: value === null ? 'not computable' : S.reliabilityLabel(value) } };
}

// Rule 8: questionnaire weighted means, mapped to Table 3-9.
const label = m => (m === null ? null : { mean: round2(m), ...interpretMean(m) });
function questionnaires(rows, map) {
  if (!rows?.length) return null;
  const itemCols = Object.keys(rows[0]).filter(c => /^[AB]\d+$/i.test(c));
  const mapByItem = new Map((map ?? []).map(m => [m.item.toUpperCase(), m]));
  const problems = [];
  const byForm = {};
  for (const form of [...new Set(rows.map(r => (r.form ?? '').toLowerCase()))].filter(Boolean)) {
    const mine = rows.filter(r => (r.form ?? '').toLowerCase() === form);
    const items = itemCols.map(c => {
      const values = mine.map(r => num(r[c])).filter(v => v !== null);
      for (const v of values) if (!Number.isInteger(v) || v < 1 || v > 5) problems.push(`${form} ${c}: value ${v} outside 1-5`);
      return { item: c.toUpperCase(), values };
    }).filter(i => i.values.length);
    const group = key => {
      const groups = new Map();
      for (const i of items) {
        const m = mapByItem.get(i.item);
        if (!m) continue;
        const g = m[key];
        if (!groups.has(g)) groups.set(g, { [key]: g, dimension: m.dimension, items: [], values: [] });
        groups.get(g).items.push(i.item); groups.get(g).values.push(...i.values);
      }
      return [...groups.values()].map(g => ({ ...g, nResponses: g.values.length, values: undefined, ...label(S.mean(g.values)) }));
    };
    byForm[form] = {
      respondents: mine.length,
      items: items.map(i => ({ item: i.item, n: i.values.length, subcharacteristic: mapByItem.get(i.item)?.subcharacteristic ?? null, ...label(S.mean(i.values)) })),
      subcharacteristics: map ? group('subcharacteristic') : null,
      dimensions: map ? group('dimension') : null,
      unmappedItems: map ? items.map(i => i.item).filter(i => !mapByItem.has(i)) : null,
    };
  }
  // Cronbach's alpha from the study sample (author decision 2026-11-25: no pilot group), for the
  // student questionnaire only (A items), per dimension, over the student respondents and the items
  // they answered. The expert questionnaire (three IT experts; author decision 2026-11-25) is
  // reported with weighted means only.
  let reliability = null;
  if (map?.length) {
    const answered = new Set(Object.keys(rows[0]).filter(c => /^[AB]\d+$/i.test(c) && rows.some(r => num(r[c]) !== null)).map(c => c.toUpperCase()));
    const column = item => Object.keys(rows[0]).find(c => c.toUpperCase() === item);
    const groups = new Map();
    for (const m of map) {
      const item = m.item.toUpperCase();
      if (!answered.has(item) || !item.startsWith('A')) continue;
      const form = 'student', key = `${form}\u0000${m.dimension}`;
      if (!groups.has(key)) groups.set(key, { form, dimension: m.dimension, items: [] });
      groups.get(key).items.push(column(item));
    }
    reliability = [...groups.values()].map(({ form, dimension, items }) => {
      const respondents = rows.filter(r => (r.form ?? '').toLowerCase() === form);
      const complete = respondents.map(r => items.map(c => num(r[c]))).filter(v => v.every(x => x !== null));
      const alpha = items.length >= 2 && complete.length >= 2 ? S.cronbachAlpha(complete) : null;
      return { form, dimension, items: items.length, respondents: complete.length, excludedIncomplete: respondents.length - complete.length,
        alpha, interpretation: alpha === null ? 'not computable' : S.reliabilityLabel(alpha) };
    });
  }
  return { byForm, reliability, reliabilityScope: 'student questionnaire only; expert questionnaire: weighted means only', mapProvided: Boolean(map?.length), problems };
}

// Rule 9 (AI Output Quality rating) is dropped (author decision 2026-11-30, adviser-approved): the
// AI feedback explanations are evaluated only through the ISO/IEC 25010 questionnaires.

export function analyzeStudy({ students = [], testItems = [], ctaResponses = [], violations = [], episodes = [],
  questionnaire = null, questionnaireMap = null, timings = [], testFlags = [], testViolations = [], mastery = [] } = {},
  { convertOtherVersions = false } = {}) {
  // Rule 11: exclusions.
  const testAccounts = students.filter(s => bool(s.testAccount)).map(s => s.pseudonym);
  const included = new Set(students.filter(s => !bool(s.testAccount)).map(s => s.pseudonym));
  const f = forms(testItems, included, { convertOtherVersions });
  const isConverted = p => f.converted.pretest.has(p) || f.converted.posttest.has(p);
  const ctaResult = ctaScores(ctaResponses, included);
  const ctaFlagged = new Set(ctaResult.effort.filter(e => e.flagged).map(e => e.pseudonym));

  // Test-taking effort: Response Time Effort and answer patterns (effort.js). Each item's threshold
  // is 2 s + 1 s per intermediate step (its steps come from test-items.csv); a participant is flagged
  // when RTE < 0.90 on a study form or the answers on it are all the same or strictly alternating.
  const thresholds = itemThresholds(testItems.filter(t => ['pretest', 'posttest'].some(kind => t.kind === kind && t.testSetId === f.info[kind]?.testSetId)));
  const effortPerStudent = [...included].sort().map(p => {
    const entry = { pseudonym: p, flagged: false, reasons: [] };
    for (const kind of ['pretest', 'posttest']) {
      const setId = f.info[kind]?.testSetId;
      if (!setId || !f[kind].has(p)) { entry[kind] = null; continue; }
      const rte = responseTimeEffort(timings.filter(t => t.pseudonym === p && t.kind === kind && t.testSetId === setId), thresholds);
      const pattern = testFlags.find(t => t.pseudonym === p && t.kind === kind && t.testSetId === setId);
      entry[kind] = { ...rte, allSame: bool(pattern?.allSame), alternating: bool(pattern?.alternating) };
      if (rte.flagged) entry.reasons.push(`${kind} RTE < ${RTE_FLAG_BELOW.toFixed(2)}`);
      if (entry[kind].allSame) entry.reasons.push(`${kind} all answers the same`);
      if (entry[kind].alternating) entry.reasons.push(`${kind} answers strictly alternating`);
    }
    entry.flagged = entry.reasons.length > 0;
    return entry;
  });
  const flaggedSet = new Set(effortPerStudent.filter(e => e.flagged).map(e => e.pseudonym));
  const effort = { method: 'Response Time Effort (Wise & Kong, 2005); rule-based thresholds: 2 s + 1 s per intermediate step', baseMs: RTE_BASE_MS,
    perStepMs: RTE_PER_STEP_MS, flagBelow: RTE_FLAG_BELOW,
    timedParticipants: effortPerStudent.filter(e => (e.pretest?.timedItems ?? 0) + (e.posttest?.timedItems ?? 0) > 0).length,
    thresholds: [...thresholds.entries()].map(([key, t]) => { const [kind, testSetId, position] = key.split('|'); return { kind, testSetId, position: Number(position), ...t }; })
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.position - b.position),
    perStudent: effortPerStudent, flagged: [...flaggedSet] };

  // Rules 2-5 and 7, for a subset of participants (keep): pre/post, Hake, per connective, KR-20, Objective 5.
  const score = (form, p) => { const items = form.get(p).items; return pct(S.sum(items.map(i => i.correct)), items.length); };
  // Per participant on the study forms: the same score as the pre/post comparison (the admin
  // dashboard shows these; a test on another form gives no score here).
  const scores = [...included].sort().map(p => {
    const pre = f.pretest.has(p) ? score(f.pretest, p) : null, post = f.posttest.has(p) ? score(f.posttest, p) : null;
    return { pseudonym: p, pre, post, gain: pre !== null && post !== null ? post - pre : null };
  });
  function prePostResults(keep, keepCta = keep) {
    const paired = [...included].filter(p => keep(p) && f.pretest.has(p) && f.posttest.has(p)).sort();
    const prePct = paired.map(p => score(f.pretest, p)), postPct = paired.map(p => score(f.posttest, p));
    const prePost = paired.length ? { ...pairedComparison(prePct, postPct), hake: hakeGain(prePct, postPct) } : null;
    // Per operation: descriptive only (a few items each, e.g. 3), so no normality or significance tests.
    const perConnective = paired.length ? CONNECTIVES.map(c => {
      const sub = (form, p) => { const items = form.get(p).items.filter(i => i.connective === c); return items.length ? pct(S.sum(items.map(i => i.correct)), items.length) : null; };
      const pre = paired.map(p => sub(f.pretest, p)), post = paired.map(p => sub(f.posttest, p));
      return { connective: c, items: f.info.pretest?.perOperation[c] ?? 0, descriptiveOnly: true,
        pre: S.describe(pre), post: S.describe(post), gain: S.describe(post.map((v, i) => v - pre[i])), hake: hakeGain(pre, post) };
    }) : [];
    // Per level (Level 2 /15 and Level 3 /5 on v4): descriptive only, beside the totals. Correct
    // answers (M, SD) and percentages; levels from the pre-test form (both forms share them).
    const levels = f.info.pretest?.perLevel && f.info.posttest?.perLevel ? Object.keys(f.info.pretest.perLevel).map(Number) : [];
    const exact = paired.filter(p => !isConverted(p));   // per level needs the study form's own items
    const perLevel = exact.length ? levels.map(level => {
      const correct = (form, p) => S.sum(form.get(p).items.filter(i => i.level === level).map(i => i.correct));
      const items = f.info.pretest.perLevel[level];
      const pre = exact.map(p => correct(f.pretest, p)), post = exact.map(p => correct(f.posttest, p));
      return { level, items, postItems: f.info.posttest.perLevel[level] ?? 0, descriptiveOnly: true,
        preCorrect: S.describe(pre), postCorrect: S.describe(post),
        pre: S.describe(pre.map(v => pct(v, items))), post: S.describe(post.map(v => pct(v, items))),
        gain: S.describe(post.map((v, i) => pct(v, items) - pct(pre[i], items))) };
    }) : [];
    // Rule 5: KR-20 per form, on every kept participant who took that form.
    const reliability = ['pretest', 'posttest'].map(kind => {
      const rows = [...f[kind].entries()].filter(([p]) => keep(p) && !f.converted[kind].has(p)).map(([, s]) => s.items.map(i => i.correct));
      const value = rows.length >= 2 ? S.kr20(rows) : null;
      return { form: kind, testSetId: f.info[kind]?.testSetId ?? null, n: rows.length, k: f.info[kind]?.items ?? null, kr20: value, interpretation: S.reliabilityLabel(value) };
    });
    // Rule 7: Objective 5, mastery gain (percentage points) and CTA%.
    const both = paired.filter(p => ctaResult.perStudent.has(p) && keepCta(p));
    let objective5 = null;
    if (both.length >= 3) {
      const gain = both.map(p => score(f.posttest, p) - score(f.pretest, p)), ctaP = both.map(p => ctaResult.perStudent.get(p).percentage);
      const ng = normality(gain), nc = normality(ctaP), usePearson = ng.normal && nc.normal;
      const pr = S.pearson(gain, ctaP), sp = S.spearman(gain, ctaP);
      objective5 = { n: both.length, normality: { gain: ng, cta: nc }, method: usePearson ? 'Pearson r' : 'Spearman rho',
        coefficient: usePearson ? pr.r : sp.rho, p: usePearson ? pr.p : sp.p, pearson: pr, spearman: sp };
    }
    return { paired, prePost, perConnective, perLevel, reliability, objective5 };
  }
  const all = prePostResults(() => true);
  // Without flagged participants: pre/post without test-flagged; Objective 5 also without CTA-flagged.
  const clean = prePostResults(p => !flaggedSet.has(p), p => !flaggedSet.has(p) && !ctaFlagged.has(p));
  const { paired, prePost: overall, perConnective, perLevel, reliability, objective5 } = all;

  // Rule 6: CTA, for all participants and again without CTA-flagged participants.
  const ctaBlock = keep => {
    const kept = [...ctaResult.perStudent.entries()].filter(([p]) => included.has(p) && keep(p));
    return { n: kept.length, raw: S.describe(kept.map(([, v]) => v.raw)), percentage: S.describe(kept.map(([, v]) => v.percentage)),
      bands: Object.fromEntries(CTA_BANDS.map(b => [b, kept.filter(([, v]) => v.band === b).length])) };
  };
  // Mean level (1-4) per CTA question over the complete attempts analysed, hardest (lowest) first.
  const ctaQuestions = new Map();
  for (const r of ctaResponses) {
    if (!included.has(r.pseudonym) || ctaResult.perStudent.get(r.pseudonym)?.attempt !== r.attempt) continue;
    if (!ctaQuestions.has(r.questionId)) ctaQuestions.set(r.questionId, { questionId: r.questionId, task: Number(r.task), criterion: r.criterion, levels: [] });
    ctaQuestions.get(r.questionId).levels.push(Number(r.level));
  }
  const ctaPerQuestion = [...ctaQuestions.values()].map(q => ({ questionId: q.questionId, task: q.task, criterion: q.criterion, n: q.levels.length, meanLevel: S.mean(q.levels) }))
    .sort((a, b) => a.meanLevel - b.meanLevel || a.task - b.task || a.questionId.localeCompare(b.questionId));

  // Rule 10: error log, time on task, episodes. The same counting for practice (violations.csv)
  // and, by phase, for the mistake codes found in the pre-test and post-test on the study forms.
  const mistakeCounts = rows => {
    const total = S.sum(rows.map(v => Number(v.count)));
    const perMisconception = VIOLATION_IDENTIFIERS.map(id => {
      const n = S.sum(rows.filter(v => v.violationIdentifier === id).map(v => Number(v.count)));
      return { violationIdentifier: id, connective: PREFIX_CONNECTIVE[id.split('_')[0]], frequency: n, percentage: total ? n / total * 100 : null };
    });
    const perConnective = CONNECTIVES.map(c => {
      const n = S.sum(perMisconception.filter(m => m.connective === c).map(m => m.frequency));
      return { connective: c, frequency: n, percentage: total ? n / total * 100 : null };
    });
    return { total, perMisconception, perConnective };
  };
  const myViolations = violations.filter(v => included.has(v.pseudonym));
  const practiceCounts = mistakeCounts(myViolations);
  const { total: totalViolations, perMisconception, perConnective: perConnectiveErrors } = practiceCounts;
  const testPhase = kind => mistakeCounts(testViolations.filter(v => included.has(v.pseudonym) && v.kind === kind && v.testSetId === f.info[kind]?.testSetId));
  const byPhase = { pretest: testPhase('pretest'), practice: practiceCounts, posttest: testPhase('posttest') };
  // Mastery: participants whose stored mastery status is mastered, per connective.
  const masteredBy = c => new Set(mastery.filter(m => included.has(m.pseudonym) && m.connective === c && bool(m.mastered)).map(m => m.pseudonym)).size;
  const masteryResult = { participants: included.size, perConnective: CONNECTIVES.map(c => ({ connective: c, mastered: masteredBy(c) })) };
  const analysedStudents = students.filter(s => included.has(s.pseudonym));
  const numbers = key => analysedStudents.map(s => num(s[key])).filter(v => v !== null);
  const myEpisodes = episodes.filter(e => included.has(e.pseudonym));
  const episodeMeasures = VIOLATION_IDENTIFIERS.map(id => {
    const mine = myEpisodes.filter(e => e.violationIdentifier === id), resolved = mine.filter(e => e.status === 'resolved');
    return { violationIdentifier: id, opened: mine.length, resolved: resolved.length, needsSupport: mine.filter(e => e.status === 'needs-support').length,
      resolutionRate: mine.length ? resolved.length / mine.length : null,
      medianAttemptsToResolve: S.median(resolved.map(e => num(e.attemptsToResolve)).filter(v => v !== null)) };
  }).filter(m => m.opened);

  // Rule 11: attrition.
  const attrition = [...included].sort().map(p => {
    const missing = [!f.pretest.has(p) && 'pre-test', !f.posttest.has(p) && 'post-test', !ctaResult.perStudent.has(p) && (ctaResult.incomplete.has(p) ? 'CTA incomplete' : 'CTA')].filter(Boolean);
    return { pseudonym: p, missing };
  });
  const complete = attrition.filter(a => !a.missing.length).length;

  return {
    sample: {
      accountsInExport: students.length, testAccountsExcluded: testAccounts.length, analysed: included.size,
      withPretest: [...included].filter(p => f.pretest.has(p)).length, withPosttest: [...included].filter(p => f.posttest.has(p)).length,
      paired: paired.length, withCTA: [...ctaResult.perStudent.keys()].filter(p => included.has(p)).length, completeDatasets: complete, targetCompleteDatasets: 30,
      forms: f.info, otherForms: f.otherForms.length, missing: attrition.filter(a => a.missing.length),
      converted: ['pretest', 'posttest'].flatMap(kind => [...f.converted[kind]].sort().map(p => ({ pseudonym: p, kind, testSetId: f[kind].get(p).testSetId, items: f[kind].get(p).items.length }))),
      questionnaireStudentResponses: questionnaire ? questionnaire.filter(r => (r.form ?? '').toLowerCase() === 'student').length : null,
    },
    prePost: overall, perConnective, perLevel, reliability, effort, scores, mastery: masteryResult,
    excludingFlagged: { flagged: flaggedSet.size, paired: clean.paired.length, prePost: clean.prePost, perConnective: clean.perConnective, perLevel: clean.perLevel,
      reliability: clean.reliability, objective5: clean.objective5 },
    cta: { ...ctaBlock(() => true), perQuestion: ctaPerQuestion, scoring: 'automatic: the chosen options\' rubric levels, scored by summarizeCTA (raw 12-48; CTA% = (raw - 12) / 36 x 100)',
      byReviewStatus: ctaResult.byReviewStatus, incomplete: ctaResult.incomplete.size, alpha: ctaResult.alpha,
      effort: { rapidBelowSeconds: CTA_RAPID_SECONDS, flagBelow: RTE_FLAG_BELOW, perStudent: ctaResult.effort, flagged: [...ctaFlagged] },
      excludingFlagged: { flagged: ctaFlagged.size, ...ctaBlock(p => !ctaFlagged.has(p)) } },
    objective5,
    questionnaires: questionnaires(questionnaire, questionnaireMap),
    errorLog: { totalViolations, perMisconception, perConnective: perConnectiveErrors, byPhase,
      timeOnTaskMinutes: S.describe(numbers('sessionMinutes')), practiceAttempts: S.describe(numbers('practiceAttempts')),
      distinctExercises: S.describe(numbers('distinctExercises')), episodes: episodeMeasures },
  };
}
