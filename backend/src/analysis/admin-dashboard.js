import { analyzeStudy, CONNECTIVES } from './study-analysis.js';
import { MISCONCEPTION_TITLES } from '../config/misconception-titles.js';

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

export function adminDashboard(data) {
  const results = analyzeStudy(data);
  const identity = new Map((data.identities ?? []).map(i => [i.pseudonym, i]));
  const scores = new Map(results.scores.map(s => [s.pseudonym, s]));
  const ctaSubmitted = new Set((data.ctaResponses ?? []).map(r => r.pseudonym));
  const analysed = (data.students ?? []).filter(s => !bool(s.testAccount));
  const participants = analysed.map(s => {
    const who = identity.get(s.pseudonym), score = scores.get(s.pseudonym);
    return { code: who?.participantCode ?? s.pseudonym, pseudonym: s.pseudonym, consent: Boolean(who?.consent), consentVersion: who?.consentVersion ?? null,
      pretestSubmitted: has(s.pretestTotal), practiceAttempts: Number(s.practiceAttempts) || 0, posttestSubmitted: has(s.posttestTotal),
      ctaSubmitted: ctaSubmitted.has(s.pseudonym), pre: score?.pre ?? null, post: score?.post ?? null, gain: score?.gain ?? null };
  }).sort(byCode);
  const phase = counts => ({ total: counts.total, perConnective: counts.perConnective,
    top: counts.perMisconception.filter(m => m.frequency > 0).map(titled).sort((a, b) => b.frequency - a.frequency || a.violationIdentifier.localeCompare(b.violationIdentifier)) });
  return {
    generatedAt: data.summary?.generatedAt ?? new Date().toISOString(),
    studyForms: { pretest: results.sample.forms.pretest?.testSetId ?? null, posttest: results.sample.forms.posttest?.testSetId ?? null },
    excluded: { testAccounts: results.sample.testAccountsExcluded, adminAccounts: 'never exported' },
    participants,
    misconceptions: Object.fromEntries(PHASES.map(p => [p, phase(results.errorLog.byPhase[p])])),
    mastery: results.mastery,
    cta: { n: results.cta.n, raw: results.cta.raw, percentage: results.cta.percentage, bands: results.cta.bands, perQuestion: results.cta.perQuestion },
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
