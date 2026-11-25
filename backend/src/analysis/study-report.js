// Renders the Chapter 4 results (study-analysis.js) as Markdown tables.
const f = (v, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? 'n/a' : Number(v).toFixed(d));
const fp = p => (p === null || p === undefined ? 'n/a' : p < 0.001 ? '< .001' : p.toFixed(3).replace(/^0/, ''));
const yes = b => (b ? 'yes' : 'no');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const formLabel = form => (form ? `${form.testSetId}, ${form.items} items` : 'none');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map(r => `| ${r.join(' | ')} |`), ''];
const desc = d => (d?.n ? `${f(d.mean)} (${f(d.sd)})` : 'n/a');

function testLine(c) {
  if (!c) return 'n/a';
  if (c.test === 'paired t-test') {
    const t = c.tTest;
    return `t(${t.df}) = ${f(t.t, 3)}, p ${fp(t.p).startsWith('<') ? fp(t.p) : `= ${fp(t.p)}`}, d = ${f(t.cohensD, 2)} (${t.dLabel})`;
  }
  const w = c.wilcoxon;
  if (!w.n) return 'no non-zero differences';
  return `T = ${f(w.T, 1)} (T+ = ${f(w.Tplus, 1)}, T- = ${f(w.Tminus, 1)}), ${w.method === 'exact' ? 'exact' : `z = ${f(w.z, 3)}`}, ` +
    `p ${fp(w.p).startsWith('<') ? fp(w.p) : `= ${fp(w.p)}`}, r = ${f(w.rankBiserial, 2)}`;
}

// Pre/post results (4.2-4.6) for one group of participants; h(number, title) gives the heading.
const mainHeading = (number, title) => `## ${number} ${title}`;
function renderPrePost(out, { pp, perConnective, perLevel = [], reliability }, h) {
  const r = { perConnective, perLevel, reliability };
  if (pp) {
    out.push(h('4.2', 'Normality (Shapiro-Wilk)'), '', ...table(['Variable', 'n', 'W', 'p', 'Normal (p >= .05)'],
      [['Pre-test %', pp.normality.pre], ['Post-test %', pp.normality.post], ['Gain (post - pre)', pp.normality.gain]]
        .map(([name, sw]) => [name, sw.n, f(sw.W, 3), fp(sw.p), yes(sw.normal)])));
    out.push(h('4.3', 'Pre-test and post-test'), '', ...table(['Measure', 'n', 'Mean %', 'SD', 'Median'],
      [['Pre-test', pp.pre], ['Post-test', pp.post], ['Gain (points)', pp.gain]].map(([name, d]) => [name, d.n, f(d.mean), f(d.sd), f(d.median)])));
    out.push(`**Test:** ${pp.test}, chosen because the gains were ${pp.normality.gain.normal ? '' : 'not '}normally distributed. ${testLine(pp)}.`, '',
      `Mean gain ${f(pp.gain.mean)} points, 95% CI [${f(pp.ci95MeanGain?.[0])}, ${f(pp.ci95MeanGain?.[1])}].`, '');
    out.push(h('4.4', 'Normalized gain (Hake)'), '', ...table(['Measure', 'g', 'Level'], [
      ['Class-average g (from mean pre % and mean post %)', f(pp.hake.classAverage, 3), pp.hake.classAverageLabel ?? 'n/a'],
      [`Mean of individual g (n = ${pp.hake.nIndividual}; ${pp.hake.excludedPre100} excluded with pre = 100%)`, f(pp.hake.meanIndividual, 3), pp.hake.meanIndividualLabel ?? 'n/a']]));
    const k = r.perConnective[0]?.items;
    out.push(h('4.5', `Mastery gain per connective (${k} items each; descriptive)`), '', ...table(['Connective', 'Items', 'Pre % M (SD)', 'Post % M (SD)', 'Gain M (SD)', 'Hake g'],
      r.perConnective.map(c => [cap(c.connective), c.items, desc(c.pre), desc(c.post), desc(c.gain), `${f(c.hake.classAverage, 3)} (${c.hake.classAverageLabel ?? 'n/a'})`])));
    out.push(`Descriptive only: with ${k} items per connective, scores move in steps of ${f(100 / k, 1)} points, too coarse for per-connective significance tests.`, '');
    if (r.perLevel.length) {
      const total = r.perLevel.reduce((s, l) => s + l.items, 0);
      out.push(`**Per level (descriptive), beside the totals:** correct answers M (SD) out of the items at each level, and the percentage.`, '',
        ...table(['Level', 'Items', 'Pre correct M (SD)', 'Post correct M (SD)', 'Pre % M (SD)', 'Post % M (SD)', 'Gain M (SD)'], [
          ...r.perLevel.map(l => [`Level ${l.level}`, l.items, desc(l.preCorrect), desc(l.postCorrect), desc(l.pre), desc(l.post), desc(l.gain)]),
          ['Total', total, '', '', desc(pp.pre), desc(pp.post), desc(pp.gain)]]),
        'No significance tests per level: the levels are descriptive; the pre/post test above uses the total.', '');
    }
  } else out.push(h('4.2 - 4.5', 'Pre-test and post-test'), '', 'No participant has both test forms.', '');

  out.push(h('4.6', 'Reliability of the mastery test (KR-20)'), '', ...table(['Form', 'n', 'Items', 'KR-20', 'Interpretation'],
    r.reliability.map(x => [cap(x.form), x.n, x.k, f(x.kr20, 3), x.interpretation ?? 'n/a'])),
  'KR-20 uses the population variance of total scores, so it equals Cronbach\'s alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.', '');

}
function renderObjective5(out, o, h) {
  out.push(h('4.8', 'Mastery gain and critical thinking transfer (Objective 5)'), '');
  if (o) out.push(...table(['Variable', 'W', 'p', 'Normal'], [['Gain (points)', o.normality.gain], ['CTA %', o.normality.cta]].map(([n, sw]) => [n, f(sw.W, 3), fp(sw.p), yes(sw.normal)])),
    `**${o.method}** = ${f(o.coefficient, 3)}, p ${fp(o.p).startsWith('<') ? fp(o.p) : `= ${fp(o.p)}`}, n = ${o.n}.${o.method === 'Spearman rho' ? ' Spearman is used because at least one variable is not normally distributed.' : ''}`, '');
  else out.push('Fewer than three participants have both a gain and a CTA score.', '');

}

export function renderStudyReport(r, { title = 'Chapter 4 results', banner = null, inputs = [] } = {}) {
  const out = [`# ${title}`, ''];
  if (banner) out.push(`> **${banner}**`, '');
  out.push(`Generated ${new Date().toISOString().slice(0, 10)} by \`backend/scripts/analyze-study.js\` (read-only). Every number is also in the JSON file. Inputs: ${inputs.join(', ') || 'n/a'}.`, '');

  // 4.1 Sample
  const s = r.sample;
  out.push('## 4.1 Respondents and data completeness', '',
    ...table(['', 'n'], [['Accounts in the export', s.accountsInExport], ['Test accounts excluded', s.testAccountsExcluded], ['Participants analysed', s.analysed],
      [`Took the pre-test (${formLabel(s.forms?.pretest)})`, s.withPretest], [`Took the post-test (${formLabel(s.forms?.posttest)})`, s.withPosttest], ['Pre-test and post-test (paired)', s.paired],
      ['CTA submitted (scored automatically)', s.withCTA], [`**Complete datasets** (pre-test, post-test, CTA; target ${s.targetCompleteDatasets})`, `**${s.completeDatasets}**`],
      ...(s.questionnaireStudentResponses !== null ? [['Student questionnaire responses', s.questionnaireStudentResponses]] : [])]));
  if (s.otherForms) out.push(`${s.otherForms} test session(s) were on another test form and are not analysed.`, '');
  if (s.missing.length) out.push('**Attrition** (participants missing an instrument):', '', ...table(['Participant', 'Missing'], s.missing.map(m => [m.pseudonym, m.missing.join(', ')])));
  else out.push('No participant is missing an instrument.', '');

  renderPrePost(out, { pp: r.prePost, perConnective: r.perConnective, perLevel: r.perLevel, reliability: r.reliability }, mainHeading);

  // 4.7 CTA (ordered multiple choice, scored automatically), all participants and without CTA-flagged.
  const c = r.cta;
  const ctaTables = (block, label) => [
    `${label}CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. ` + (block.n ? `n = ${block.n}; mean ${f(block.percentage.mean)}%, SD ${f(block.percentage.sd)}, median ${f(block.percentage.median)}.` : 'No CTA scores yet.'), '',
    ...table(['Band', 'Range', 'f', '%'], [['High Transfer', '85-100'], ['Moderate', '70-84'], ['Partial', '55-69'], ['Minimal', 'below 55']]
      .map(([band, range]) => [band, range, block.bands[band], block.n ? f(block.bands[band] / block.n * 100, 1) : 'n/a']))];
  out.push('## 4.7 Critical Thinking Transfer (CTA)', '',
    'Ordered multiple choice, scored automatically: each answer is the rubric level (1-4) of the chosen option for its criterion; the existing rubric code totals the 12 levels (raw 12-48). There are no raters, so no inter-rater reliability.', '',
    ...ctaTables(c, ''),
    `Instrument review status of the scored attempts: ${Object.entries(c.byReviewStatus).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}; ${c.incomplete} attempt(s) incomplete.`, '',
    ...table(['Reliability over the 12 CTA items', 'Value'], [['Items (k)', c.alpha.k], ['Complete attempts (n)', c.alpha.n],
      ["Cronbach's alpha", `${f(c.alpha.alpha, 3)} (${c.alpha.interpretation})`]]));
  out.push(`**CTA effort screening:** a response under ${c.effort.rapidBelowSeconds} s is a rapid guess; a participant is flagged when CTA RTE < ${c.effort.flagBelow.toFixed(2)} or the same displayed position was chosen on all 12 questions. Flagged: ${c.effort.flagged.length}.`, '');
  const ctaFlaggedRows = c.effort.perStudent.filter(e => e.flagged);
  if (ctaFlaggedRows.length) out.push(...table(['Participant', 'CTA RTE', 'Reasons'], ctaFlaggedRows.map(e => [e.pseudonym, f(e.rte, 2), e.reasons.join('; ')])));
  out.push(`### CTA excluding CTA-flagged participants (${c.excludingFlagged.flagged} excluded)`, '', ...ctaTables(c.excludingFlagged, ''));

  renderObjective5(out, r.objective5, mainHeading);

  // 4.9 Questionnaires
  const q = r.questionnaires;
  out.push('## 4.9 ISO/IEC 25010 questionnaires', '');
  if (!q) out.push('No questionnaire file supplied.', '');
  else {
    if (!q.mapProvided) out.push('No item map supplied (`--questionnaire-map`): only per-item means are reported.', '');
    for (const [form, data] of Object.entries(q.byForm)) {
      out.push(`### ${cap(form)} respondents (n = ${data.respondents})`, '');
      const row = (name, x) => [name, x.n ?? x.nResponses, f(x.mean), x.verbal, x.qualitative];
      if (data.dimensions) out.push(...table(['Dimension', 'Responses', 'Weighted mean', 'Verbal interpretation', 'Qualitative description'], data.dimensions.map(d => row(d.dimension, d))));
      if (data.subcharacteristics) out.push(...table(['Sub-characteristic', 'Responses', 'Weighted mean', 'Verbal interpretation', 'Qualitative description'], data.subcharacteristics.map(d => row(d.subcharacteristic, d))));
      out.push(...table(['Item', 'n', 'Weighted mean', 'Verbal interpretation', 'Qualitative description'], data.items.map(i => row(i.item, i))));
      if (data.unmappedItems?.length) out.push(`Items not in the map: ${data.unmappedItems.join(', ')}.`, '');
    }
    if (q.reliability) out.push('### Reliability (student questionnaire, study sample, Cronbach\'s alpha per dimension)', '', ...table(['Questionnaire', 'Dimension', 'Items', 'Complete responses', 'Alpha', 'Interpretation'],
      q.reliability.map(x => [cap(x.form), x.dimension, x.items, x.respondents, f(x.alpha, 3), x.interpretation])),
      'Alpha uses the student respondents\' complete responses (listwise). 0.70 acceptable, 0.80 good. The expert questionnaire (three IT experts) is reported with weighted means only.', '');
    if (q.problems.length) out.push(`**Data problems:** ${q.problems.join('; ')}.`, '');
  }

  // 4.10 AI output quality
  const a = r.aiOutputQuality;
  out.push('## 4.10 AI Output Quality', '');
  if (!a) out.push('No AI ratings file supplied.', '');
  else {
    out.push(`${a.agreement} Each criterion and the overall AOQS must reach 4.00.`, '');
    for (const round of a.byRound) {
      out.push(`### Round: ${round.round} (${round.aiOutputs} AI outputs${round.fallbackItems ? `, ${round.fallbackItems} fallback explanations for comparison` : ''})`, '',
        ...table(['Criterion', 'Ratings', 'Mean', 'Interpretation (Table 3-9)', 'Reaches 4.00'], [
          ...Object.entries(round.criteria).filter(([, d]) => d.n).map(([cr, d]) => [cap(cr), d.n, f(d.mean), `${d.verbal} (${d.qualitative})`, yes(d.meetsThreshold)]),
          ...(round.aoqs ? [['**AOQS**', round.aoqs.n, f(round.aoqs.mean), `${round.aoqs.verbal} (${round.aoqs.qualitative})`, yes(round.aoqs.meetsThreshold)]] : [])]),
        `**${round.accepted ? 'Accepted' : 'Not accepted'}.**${round.criteriaBelowThreshold.length ? ` Below 4.00: ${round.criteriaBelowThreshold.join(', ')}.` : ''}`, '');
      if (round.fallbackComparison) out.push(...table(['Fallback explanations (comparison)', 'Ratings', 'Mean'],
        Object.entries(round.fallbackComparison).filter(([, d]) => d.n).map(([cr, d]) => [cap(cr), d.n, f(d.mean)])));
    }
  }

  // 4.12 Effort screening, then every pre/post result again excluding flagged participants (after 4.11).
  const effortSection = () => {
    const ef = r.effort, x = r.excludingFlagged;
    out.push('## 4.12 Test-taking effort and answer patterns', '',
      `Response Time Effort (Wise & Kong, 2005): a response is a rapid guess when its active time is under ${ef.baseMs / 1000} s plus ${ef.perStepMs / 1000} s per intermediate step of the item. RTE is the share of a participant's timed items answered at or above that threshold; RTE < ${ef.flagBelow.toFixed(2)} on either test is flagged. A test whose answers are all the same or strictly alternating is flagged too. Response time = active time with the question on screen.`, '',
      ...table(['', 'n'], [['Participants with timing', ef.timedParticipants], ['Item thresholds (3 s + 1 s per step)', [...new Set(ef.thresholds.map(t => t.thresholdMs))].sort((x, y) => x - y).map(ms => `${ms / 1000} s`).join(', ') || 'n/a'],
        ['**Flagged participants**', `**${ef.flagged.length}**`]]));
    const flagged = ef.perStudent.filter(e => e.flagged);
    if (flagged.length) out.push(...table(['Participant', 'Pre-test RTE', 'Post-test RTE', 'Reasons'],
      flagged.map(e => [e.pseudonym, f(e.pretest?.rte, 2), f(e.posttest?.rte, 2), e.reasons.join('; ')])));
    else out.push('No participant is flagged.', '');
    out.push(`### Pre/post results excluding flagged participants (${x.flagged} excluded; ${x.paired} paired)`, '',
      'The same analyses as 4.2-4.6 and 4.8, without the flagged participants. Compare with the results for all participants above.', '');
    const sub = (number, title) => `#### ${number}x ${title} (excluding flagged participants)`;
    renderPrePost(out, { pp: x.prePost, perConnective: x.perConnective, perLevel: x.perLevel, reliability: x.reliability }, sub);
    renderObjective5(out, x.objective5, sub);
  };

  // 4.11 Error log
  const e = r.errorLog;
  out.push('## 4.11 Diagnostic error log and practice', '', `Total recorded misconception occurrences: ${e.totalViolations}.`, '',
    ...table(['Misconception', 'Connective', 'f', '%'], e.perMisconception.map(m => [`\`${m.violationIdentifier}\``, m.connective, m.frequency, f(m.percentage, 1)])),
    ...table(['Connective', 'f', '%'], e.perConnective.map(m => [cap(m.connective), m.frequency, f(m.percentage, 1)])),
    ...table(['Per participant', 'n', 'Mean', 'SD', 'Median', 'Min', 'Max'], [['Time on task (minutes, reconstructed sessions)', e.timeOnTaskMinutes],
      ['Practice items attempted', e.practiceAttempts], ['Distinct practice exercises', e.distinctExercises]]
      .map(([n, d]) => [n, d.n, f(d.mean), f(d.sd), f(d.median), f(d.min), f(d.max)])));
  if (e.episodes.length) out.push('Remediation episodes (remediation-v2):', '', ...table(['Misconception', 'Opened', 'Resolved', 'Needs support', 'Resolution rate', 'Median attempts to resolve'],
    e.episodes.map(m => [`\`${m.violationIdentifier}\``, m.opened, m.resolved, m.needsSupport, f(m.resolutionRate * 100, 1) + '%', f(m.medianAttemptsToResolve, 1)])));

  effortSection();
  out.push('## Method notes', '',
    '- Shapiro-Wilk: Royston (1995) AS R94, ported from R\'s `swilk.c`. p >= .05 is treated as normal.',
    '- Pre/post: if the gains are normal, a two-tailed paired t-test with Cohen\'s d = mean gain / SD of gains (0.20 small, 0.50 medium, 0.80 large). Otherwise a Wilcoxon signed-rank test as in R: zero differences dropped, exact distribution when n < 50 with no ties and no zeros, otherwise the normal approximation with tie and continuity correction. The effect size is the matched-pairs rank-biserial r = (T+ - T-)/(T+ + T-).',
    '- Hake: class-average g from mean pre % and mean post %; individual g excludes pre = 100%. High >= 0.70, medium 0.30-0.69, low < 0.30.',
    '- CTA: ordered multiple choice, scored automatically from the chosen options\' levels with the system\'s rubric code; Cronbach\'s alpha over the 12 items; rapid guess < 5 s, flag CTA RTE < 0.90 or one displayed position on all 12 answers; results reported with and without CTA-flagged participants.',
    '- Objective 5: Pearson r if both variables pass Shapiro-Wilk, otherwise Spearman rho (t-distribution p, as SciPy).',
    '- Questionnaires: weighted mean = mean of all responses for the item, sub-characteristic or dimension, rounded to 2 decimals, then Table 3-9.', '');
  return out.join('\n');
}
