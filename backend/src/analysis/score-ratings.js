import { APPLICABLE, CRITERIA, SCALE, ACCEPTABILITY_THRESHOLD, KAPPA_SUBSTANTIAL, EXPECTED_RATERS,
  fleissKappa, interpretKappa, interpretMean, meetsThreshold, round2 } from './rating-rubric.js';

const HEADER = ['rater', 'item', ...CRITERIA];

// Minimal CSV reader for the rating sheet: comma separated, optional double quotes.
function parseCsvLine(line) {
  const cells = [];
  let cell = '', quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { cells.push(cell); cell = ''; } else cell += ch;
  }
  cells.push(cell);
  return cells.map(c => c.trim());
}

// Parses one or more rating sheets into { rater, item, scores: { criterion: 1..5 } }.
// Refuses anything ambiguous: unknown items, missing or extra ratings, values outside
// 1-5, a score on a criterion that does not apply, a rater rating an item twice, or
// a rater count other than expectedRaters. Each problem is listed.
export function parseRatings(sheets, key, { expectedRaters = EXPECTED_RATERS } = {}) {
  const problems = [], ratings = [];
  for (const { name, text } of sheets) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    const header = parseCsvLine(lines[0] ?? '').map(h => h.toLowerCase());
    if (header.join(',') !== HEADER.join(',')) { problems.push(`${name}: header must be ${HEADER.join(',')}`); continue; }
    lines.slice(1).forEach((line, i) => {
      const where = `${name} line ${i + 2}`;
      const [rater, item, ...values] = parseCsvLine(line);
      const spec = key.items[item];
      if (!rater) return problems.push(`${where}: missing rater code`);
      if (!spec) return problems.push(`${where}: unknown item ${item || '(blank)'}`);
      const applicable = APPLICABLE[spec.kind], scores = {};
      CRITERIA.forEach((criterion, j) => {
        const raw = values[j] ?? '';
        if (!applicable.includes(criterion)) {
          if (raw && raw.toUpperCase() !== 'NA') problems.push(`${where}: ${criterion} does not apply to ${item}; leave NA`);
          return;
        }
        const value = Number(raw);
        if (!raw || !Number.isInteger(value) || !SCALE.includes(value)) problems.push(`${where}: ${criterion} for ${item} must be 1-5, got "${raw}"`);
        else scores[criterion] = value;
      });
      ratings.push({ rater, item, scores });
    });
  }
  const raters = [...new Set(ratings.map(r => r.rater))].sort();
  if (raters.length !== expectedRaters) problems.push(`Expected ${expectedRaters} raters, found ${raters.length} (${raters.join(', ') || 'none'})`);
  const seen = new Set();
  for (const r of ratings) {
    const id = `${r.rater}|${r.item}`;
    if (seen.has(id)) problems.push(`${r.rater} rated ${r.item} more than once`);
    seen.add(id);
  }
  for (const rater of raters) {
    const missing = Object.keys(key.items).filter(item => !seen.has(`${rater}|${item}`));
    if (missing.length) problems.push(`${rater} did not rate ${missing.length} item(s): ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', ...' : ''}`);
  }
  if (problems.length) {
    const error = new Error(`Ratings are not complete and valid:\n- ${problems.join('\n- ')}`);
    error.problems = problems;
    throw error;
  }
  return { raters, ratings };
}

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const describe = values => {
  const m = mean(values);
  return { n: values.length, mean: round2(m), exactMean: m, ...interpretMean(m), meetsThreshold: meetsThreshold(m) };
};

// Scores validated ratings. The AOQS and the 4.00 checks cover the AI outputs (AI
// explanations and AI exercises), as the manuscript specifies; the fallback
// explanations are reported beside them for comparison and never enter the AOQS.
export function scoreRatings({ raters, ratings }, key) {
  const groupOf = item => {
    const spec = key.items[item];
    if (spec.kind === 'exercise') return 'aiExercises';
    return spec.source === 'ai' ? 'aiExplanations' : 'fallbackExplanations';
  };
  const values = (filter, criterion) => ratings.filter(r => filter(r.item) && r.scores[criterion] !== undefined).map(r => r.scores[criterion]);
  const isAI = item => groupOf(item) !== 'fallbackExplanations';
  const groups = {};
  for (const group of ['aiExplanations', 'aiExercises', 'fallbackExplanations']) {
    const inGroup = item => groupOf(item) === group;
    const criteria = Object.fromEntries(CRITERIA.map(c => [c, values(inGroup, c)]).filter(([, v]) => v.length).map(([c, v]) => [c, describe(v)]));
    groups[group] = { items: Object.keys(key.items).filter(inGroup).length, criteria, overall: describe(CRITERIA.flatMap(c => values(inGroup, c))) };
  }
  // Only the criteria that apply to the rated AI items count: a sample of explanations only (AI
  // exercises were removed on 2026-11-25) has no Variety ratings, and Variety must not fail it.
  const applicableToAI = CRITERIA.filter(c => Object.keys(key.items).some(item => isAI(item) && APPLICABLE[key.items[item].kind].includes(c)));
  const aiCriteria = Object.fromEntries(applicableToAI.map(c => [c, describe(values(isAI, c))]));
  const aoqs = describe(CRITERIA.flatMap(c => values(isAI, c)));

  // Fleiss' kappa: each (item, criterion) pair is a subject rated by every rater.
  const subjects = filter => criterion => Object.keys(key.items).filter(filter)
    .filter(item => APPLICABLE[key.items[item].kind].includes(criterion))
    .map(item => raters.map(rater => ratings.find(r => r.rater === rater && r.item === item).scores[criterion]));
  const kappaOf = list => { const k = fleissKappa(list); return { kappa: k === null ? null : Math.round(k * 1000) / 1000,
    interpretation: interpretKappa(k), substantial: k !== null && k >= KAPPA_SUBSTANTIAL, subjects: list.length }; };
  const aiSubjects = subjects(isAI), allSubjects = subjects(() => true);
  // The adopted design (2026-11-24) has one rater, the thesis adviser; agreement needs two or more.
  const agreement = raters.length < 2
    ? { applicable: false, note: 'One rater: inter-rater agreement (Fleiss\' kappa) does not apply.' }
    : { applicable: true,
      aiByCriterion: Object.fromEntries(CRITERIA.map(c => [c, kappaOf(aiSubjects(c))])),
      aiOverall: kappaOf(CRITERIA.flatMap(c => aiSubjects(c))),
      allItemsOverall: kappaOf(CRITERIA.flatMap(c => allSubjects(c))) };
  const aiScores = CRITERIA.flatMap(c => values(isAI, c));
  const distribution = Object.fromEntries(SCALE.map(v => [v, aiScores.filter(x => x === v).length]));
  const failing = Object.entries(aiCriteria).filter(([, d]) => !d.meetsThreshold).map(([c]) => c);
  return {
    sampleId: key.sampleId, rubricVersion: key.rubricVersion, raters: raters.length, threshold: ACCEPTABILITY_THRESHOLD,
    aoqs, aiCriteria, groups, agreement, distribution,
    verdict: { accepted: failing.length === 0 && aoqs.meetsThreshold, criteriaBelowThreshold: failing,
      note: failing.length || !aoqs.meetsThreshold
        ? 'Below 4.00: per the manuscript, revise the corresponding prompt template and rate a newly generated sample before deployment.'
        : 'Every criterion and the overall AOQS reach 4.00.' },
  };
}

const fmt = v => (v === null || v === undefined ? 'n/a' : v.toFixed(2));
// Two decimals, or three when rounding would show 4.00 for a mean below 4.00.
const fmtMean = d => (d.exactMean !== null && !d.meetsThreshold && round2(d.exactMean) >= ACCEPTABILITY_THRESHOLD
  ? d.exactMean.toFixed(3) : fmt(d.mean));
export function resultsMarkdown(result) {
  const row = (label, d) => `| ${label} | ${d.n} | ${fmtMean(d)} | ${d.verbal ?? 'n/a'} (${d.qualitative ?? 'n/a'}) | ${d.meetsThreshold ? 'yes' : 'NO'} |`;
  const head = ['| | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |', '| --- | --- | --- | --- | --- |'];
  const out = [`# AI Output Quality results (${result.sampleId})`, '',
    `Rubric ${result.rubricVersion}, ${result.raters} rater${result.raters === 1 ? '' : 's'}. **Verdict: ${result.verdict.accepted ? 'ACCEPTED' : 'NOT ACCEPTED'}.** ${result.verdict.note}`, '',
    '## AI outputs (AOQS)', '', ...head, row('**AOQS (all AI outputs, all criteria)**', result.aoqs),
    ...Object.entries(result.aiCriteria).map(([c, d]) => row(c, d)), ''];
  for (const [group, label] of [['aiExplanations', 'AI explanations'], ['aiExercises', 'AI exercises'], ['fallbackExplanations', 'Fallback explanations (comparison; not in the AOQS)']]) {
    const g = result.groups[group];
    if (!g.items) continue;   // e.g. no exercises or no fallback items in this sample
    out.push(`## ${label} (${g.items} items)`, '', ...head, row('overall', g.overall), ...Object.entries(g.criteria).map(([c, d]) => row(c, d)), '');
  }
  const distributionLine = `AI-output ratings by scale point: ${SCALE.map(v => `${v}: ${result.distribution[v]}`).join(', ')}.`;
  if (!result.agreement.applicable) {
    out.push('## Agreement', '', result.agreement.note, '', distributionLine, '');
    return out.join('\n');
  }
  const k = d => `${d.kappa === null ? 'n/a' : d.kappa.toFixed(3)} | ${d.interpretation} | ${d.subjects}`;
  out.push(`## Agreement (Fleiss' kappa; ${KAPPA_SUBSTANTIAL} or higher is substantial)`, '', '| Subjects | Kappa | Interpretation | Item-criterion pairs |', '| --- | --- | --- | --- |',
    `| AI outputs, all criteria | ${k(result.agreement.aiOverall)} |`,
    ...Object.entries(result.agreement.aiByCriterion).map(([c, d]) => `| AI outputs, ${c} | ${k(d)} |`),
    `| All items incl. fallbacks | ${k(result.agreement.allItemsOverall)} |`, '',
    distributionLine, '',
    'Kappa treats the five scale points as unordered categories and can be low when nearly all ratings fall on 4 and 5 even if raters broadly agree; report it with the distribution above.', '');
  return out.join('\n');
}
