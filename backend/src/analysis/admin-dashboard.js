import { analyzeStudy, CONNECTIVES } from './study-analysis.js';
import { MISCONCEPTION_TITLES } from '../config/misconception-titles.js';
import { convertedScore } from '../domain/test-score.js';

// The read-only admin dashboard (author decision 2026-11-25). Every number comes from
// analyzeStudy, the function scripts/analyze-study.js uses, run on export-format rows
// (collectRemediationExport): pre/post/gain per participant, CTA, mistakes per phase and
// mastery. Admin accounts are never in the export; test accounts are flagged there and left out
// of every statistic and of the participant list here. Rows are shown by participant code
// (or the pseudonym when an account has none): never a name or an email.
const bool = v => v === true || v === 'true';
const has = v => v !== null && v !== undefined && v !== '';
const byCode = (a, b) => a.code.localeCompare(b.code, 'en', { numeric: true });
const PHASES = Object.freeze(['pretest', 'practice', 'posttest']);
const titled = m => ({ ...m, title: MISCONCEPTION_TITLES[m.violationIdentifier] ?? m.violationIdentifier });

// Each participant's own Pre % / Post %, whatever test version they took (author request
// 2026-11-27): the statistics use only the study forms (analyzeStudy), but the participant list
// shows every submitted test. When a student submitted more than one version of a kind, the
// post-test shown is the latest version (highest set ID) and the pre-test the first (lowest set ID,
// author decision 2026-11-29: a later pre-test is not a pre-test), as in the statistics.
function ownScores(testItems) {
  const sets = new Map();
  for (const r of testItems ?? []) {
    const key = `${r.pseudonym}|${r.kind}|${r.testSetId}`;
    const s = sets.get(key) ?? { pseudonym: r.pseudonym, kind: r.kind, testSetId: r.testSetId, correct: 0, total: 0 };
    s.total++; if (bool(r.isCorrect)) s.correct++;
    sets.set(key, s);
  }
  const out = new Map();
  for (const s of sets.values()) {
    const mine = out.get(s.pseudonym) ?? {};
    const held = mine[s.kind], newer = held && s.testSetId.localeCompare(held.testSetId, 'en', { numeric: true }) > 0;
    if (!held || (s.kind === 'posttest' ? newer : !newer)) mine[s.kind] = s;
    out.set(s.pseudonym, mine);
  }
  return out;
}
const percent = s => (s && s.total ? (s.correct / s.total) * 100 : null);
// Author decisions 2026-11-27 and 2026-11-29: every score taken on an older test version (e.g.
// pretest-v3 or posttest-v5, 15 items) is shown converted to the newest version in the data
// (pretest-v6 / posttest-v6, 20 items): same proportion, scaled to its item count and rounded to a
// whole number (author request 2026-11-29: no decimal point; 11/15 -> 14.7 -> 15/20). Display only: the stored answers and the statistics
// (study forms only) are unchanged, and the raw score is always shown with it.
const versionOf = testSetId => testSetId.replace(/^(pre|post)test-/, '');
const byVersion = (a, b) => a.localeCompare(b, 'en', { numeric: true });
function convertTo(score, version) {
  if (!score || !version || versionOf(score.testSetId) === version) return null;
  const scaled = convertedScore(score.correct, score.total) ?? { correct: score.correct, total: score.total };
  scaled.correct = Math.round(scaled.correct);
  return { testSetId: `${score.kind}-${version}`, from: score.testSetId, fromCorrect: score.correct, fromTotal: score.total, ...scaled };
}

// The headline results (Summary page), the same figures as the Chapter 4 report.
export function studySummary(results) {
  const pp = results.prePost, o5 = results.objective5;
  return {
    analysed: results.sample.analysed, completeDatasets: results.sample.completeDatasets, target: results.sample.targetCompleteDatasets,
    missing: results.sample.missing.length,
    converted: results.sample.converted.map(c => ({ kind: c.kind, testSetId: c.testSetId, items: c.items })),
    prePost: pp && { n: pp.n, pre: pp.pre.mean, post: pp.post.mean, gain: pp.gain.mean, test: pp.test,
      tTest: pp.tTest && { df: pp.tTest.df, t: pp.tTest.t, p: pp.tTest.p, cohensD: pp.tTest.cohensD, dLabel: pp.tTest.dLabel },
      wilcoxon: { p: pp.wilcoxon?.p ?? null }, hake: { g: pp.hake?.classAverage ?? null, label: pp.hake?.classAverageLabel ?? null } },
    cta: { n: results.cta.n, mean: results.cta.percentage?.mean ?? null, bands: results.cta.bands },
    alpha: { value: results.cta.alpha?.alpha ?? null, interpretation: results.cta.alpha?.interpretation ?? null },
    objective5: o5 && { n: o5.n, method: o5.method, coefficient: o5.coefficient, p: o5.p },
    practiceMistakes: { total: results.errorLog.byPhase.practice.total, perConnective: results.errorLog.byPhase.practice.perConnective },
    flagged: results.effort.flagged.length,
    perConnective: results.perConnective.map(c => ({ connective: c.connective, pre: c.pre?.mean ?? null, post: c.post?.mean ?? null })),
  };
}

export function adminDashboard(data) {
  // Author decision 2026-11-29 (adviser-approved): scores on an older test version (v3, v5) count in
  // the statistics, converted to the study form by proportion (analyzeStudy convertOtherVersions).
  const results = analyzeStudy(data, { convertOtherVersions: true });
  const counted = kind => new Set(results.sample.converted.filter(c => c.kind === kind).map(c => c.pseudonym));
  const convertedIn = { pretest: counted('pretest'), posttest: counted('posttest') };
  const identity = new Map((data.identities ?? []).map(i => [i.pseudonym, i]));
  const own = ownScores(data.testItems);
  const studyForms = { pretest: results.sample.forms.pretest?.testSetId ?? null, posttest: results.sample.forms.posttest?.testSetId ?? null };
  const ctaSubmitted = new Set((data.ctaResponses ?? []).map(r => r.pseudonym));
  const analysed = (data.students ?? []).filter(s => !bool(s.testAccount));
  const newest = [...new Set((data.testItems ?? []).map(r => versionOf(r.testSetId)))].sort(byVersion).at(-1) ?? null;
  const participants = analysed.map(s => {
    const who = identity.get(s.pseudonym), mine = own.get(s.pseudonym) ?? {};
    const converted = convertTo(mine.pretest, newest), postConverted = convertTo(mine.posttest, newest);
    const pre = percent(mine.pretest), post = percent(mine.posttest);
    return { code: who?.participantCode ?? s.pseudonym, pseudonym: s.pseudonym, consent: Boolean(who?.consent), consentVersion: who?.consentVersion ?? null,
      pretestSubmitted: has(s.pretestTotal), practiceAttempts: Number(s.practiceAttempts) || 0, posttestSubmitted: has(s.posttestTotal),
      ctaSubmitted: ctaSubmitted.has(s.pseudonym), pre, post, gain: pre !== null && post !== null ? post - pre : null,
      preForm: converted?.testSetId ?? mine.pretest?.testSetId ?? null, preConverted: converted,
      postForm: postConverted?.testSetId ?? mine.posttest?.testSetId ?? null, postConverted,
      preInStatistics: Boolean(mine.pretest) && (mine.pretest.testSetId === studyForms.pretest || convertedIn.pretest.has(s.pseudonym)),
      postInStatistics: Boolean(mine.posttest) && (mine.posttest.testSetId === studyForms.posttest || convertedIn.posttest.has(s.pseudonym)) };
  }).sort(byCode);
  const phase = counts => ({ total: counts.total, perConnective: counts.perConnective,
    top: counts.perMisconception.filter(m => m.frequency > 0).map(titled).sort((a, b) => b.frequency - a.frequency || a.violationIdentifier.localeCompare(b.violationIdentifier)) });
  return {
    generatedAt: data.summary?.generatedAt ?? new Date().toISOString(),
    studyForms,
    excluded: { testAccounts: results.sample.testAccountsExcluded, adminAccounts: 'never exported' },
    participants,
    misconceptions: Object.fromEntries(PHASES.map(p => [p, phase(results.errorLog.byPhase[p])])),
    mastery: results.mastery,
    cta: { n: results.cta.n, raw: results.cta.raw, percentage: results.cta.percentage, bands: results.cta.bands, perQuestion: results.cta.perQuestion },
    summary: studySummary(results),
    results,
  };
}

// One participant: practice attempts and mastery per connective, and mistake codes by phase.
// Unknown codes and test accounts give null (404).
export function studentDetail(data, code) {
  const dashboard = adminDashboard(data);
  const row = dashboard.participants.find(p => p.code === code);
  if (!row) return null;
  const mine = rows => (rows ?? []).filter(r => r.pseudonym === row.pseudonym);
  const practice = mine(data.practiceByConnective), mastered = mine(data.mastery);
  const forms = dashboard.studyForms;
  const testMistakes = kind => mine(data.testViolations).filter(v => v.kind === kind && v.testSetId === forms[kind]);
  const mistakes = { pretest: testMistakes('pretest'), practice: mine(data.violations), posttest: testMistakes('posttest') };
  return {
    participant: row,
    perConnective: CONNECTIVES.map(c => {
      const p = practice.find(r => r.connective === c);
      return { connective: c, attempts: Number(p?.attempts ?? 0), correct: Number(p?.correct ?? 0), mastered: mastered.some(m => m.connective === c && bool(m.mastered)) };
    }),
    mistakes: Object.fromEntries(PHASES.map(ph => [ph, mistakes[ph].map(v => titled({ violationIdentifier: v.violationIdentifier, connective: v.connective, count: Number(v.count) }))
      .sort((a, b) => b.count - a.count || a.violationIdentifier.localeCompare(b.violationIdentifier))])),
  };
}
