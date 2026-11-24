// SYNTHETIC data for exercising scripts/analyze-study.js. Never research data.
//   node scripts/generate-fake-study-data.js --out DIR [--seed TEXT]
// Writes an export-format folder (students.csv, test-items.csv, cta.csv, violations.csv,
// episodes.csv) plus questionnaire.csv, synthetic-questionnaire-map.csv, pilot.csv and
// ai-ratings.csv. 35 accounts: 2 flagged test accounts and 33 participants, of whom one
// misses the post-test, one has an incompletely rated CTA and one has no CTA, leaving 30
// complete datasets. The test forms reuse the real 15-item v3 structure (connective per
// position, 3 per connective); scores come from a Rasch model with pre about 45% and post about 65%.
// The questionnaire map is invented for the demo; the real one comes from the instrument.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { parseFormula } from '../src/domain/logic/formula-parser.js';
import { TEST_ITEMS_V3, TEST_ITEM_V3_ORDER } from '../src/config/test-items-v3.js';
import { VIOLATION_IDENTIFIERS } from '../src/domain/diagnostics/rule-violation-identifier.js';
import { toCsv } from '../src/analysis/remediation-export.js';

const args = process.argv.slice(2);
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
if (!valueOf('--out')) throw new Error('Usage: generate-fake-study-data.js --out DIR [--seed TEXT]');
const out = resolve(valueOf('--out')), seed = valueOf('--seed') ?? 'chapter4-demo';

function generateFakeStudy(seedText = 'chapter4-demo') {
  let state = createHash('sha256').update(seedText).digest().readUInt32LE(0);
  const rand = () => { state = (state + 0x6D2B79F5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = (m = 0, s = 1) => m + s * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const hex = n => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const likert = mu => clamp(Math.round(normal(mu, 0.6)), 1, 5);

  // The real form structure: positions 1-10 are the v1 items, 11-15 the v3 Level 2 items.
  const v1 = JSON.parse(readFileSync(new URL('../../docs/published-test-sets.json', import.meta.url), 'utf8'));
  const connectivesFor = kind => [...v1[kind].map(i => parseFormula(i.formula).type),
    ...TEST_ITEM_V3_ORDER[kind].map(id => parseFormula(TEST_ITEMS_V3.find(t => t.id === id).formula).type)];
  const form = { pretest: connectivesFor('pretest'), posttest: connectivesFor('posttest') };
  const difficulty = Array.from({ length: 15 }, (_, i) => normal(i < 10 ? -0.25 : 0.35, 0.5));

  const students = [], testItems = [], cta = [], violations = [], episodes = [];
  const raters = [`R-${hex(12)}`, `R-${hex(12)}`, `R-${hex(12)}`];
  for (let n = 1; n <= 35; n++) {
    const pseudonym = `S-${hex(12)}`, testAccount = n > 33;
    const theta = normal(0, 1), growth = normal(0.85, 0.35), thetaPost = theta + growth;
    const answer = (kind, th) => form[kind].map((connective, i) => {
      const correct = rand() < 1 / (1 + Math.exp(-(th - difficulty[i])));
      testItems.push({ pseudonym, kind, testSetId: `${kind}-v3`, position: i + 1, connective, isCorrect: correct });
      return correct;
    });
    const pre = answer('pretest', theta);
    const post = n === 31 ? null : answer('posttest', thetaPost);       // participant 31 left before the post-test
    if (n !== 33 && post) {                                             // participant 33 never reached the CTA
      const truePct = clamp(42 + 8 * thetaPost + 22 * growth + normal(0, 7), 0, 100), rawTrue = 12 + 36 * truePct / 100;
      const submission = `C-${hex(12)}`;
      const r1 = clamp(Math.round(rawTrue + normal(0, 1.4)), 12, 48), r2 = clamp(Math.round(rawTrue + normal(0, 1.4)), 12, 48);
      const base = { pseudonym, submission, instrumentId: 'cta-adviser-v1', reviewStatus: 'adviser-approved' };
      cta.push({ ...base, rater: raters[0], raterOrder: 1, tasksRated: 3, raw: r1 });
      if (n === 32) cta.push({ ...base, rater: raters[1], raterOrder: 2, tasksRated: 2, raw: '' });   // second rating unfinished
      else cta.push({ ...base, rater: raters[1], raterOrder: 2, tasksRated: 3, raw: r2 });
      if (n === 5 || n === 17) cta.push({ ...base, rater: raters[2], raterOrder: 3, tasksRated: 3, raw: Math.round(rawTrue) });   // resolutions
    }
    const counts = VIOLATION_IDENTIFIERS.map(id => ({ id, count: Math.max(0, Math.round(normal(/^(IMP|IFF)/.test(id) ? 4 : 2, 1.5))) }));
    for (const { id, count } of counts) if (count) violations.push({ pseudonym, violationIdentifier: id,
      connective: { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' }[id.split('_')[0]], count });
    const opened = counts.filter(c => c.count >= 4).slice(0, 3);
    for (const { id } of opened) {
      const status = rand() < 0.7 ? 'resolved' : rand() < 0.5 ? 'open' : 'needs-support';
      episodes.push({ pseudonym, violationIdentifier: id, status, attemptsToResolve: status === 'resolved' ? 3 + Math.floor(rand() * 6) : '' });
    }
    const practiceAttempts = 45 + Math.floor(rand() * 70);
    students.push({ pseudonym, practiceAttempts, episodesOpened: opened.length, episodesResolved: episodes.filter(e => e.pseudonym === pseudonym && e.status === 'resolved').length,
      pretestCorrect: pre.filter(Boolean).length, pretestTotal: 15, posttestCorrect: post ? post.filter(Boolean).length : '', posttestTotal: post ? 15 : '',
      sessions: 1, sessionMinutes: Math.round((150 + normal(15, 12)) * 10) / 10, practiceSessions: 1, testsInOneSession: Boolean(post),
      distinctExercises: Math.round(practiceAttempts * (0.55 + rand() * 0.25)), testAccount });
  }

  // Questionnaires: 30 student responses (A1-A30) and 5 expert responses (B1-B60).
  const respond = (form, prefix, items, lean) => ({ respondent: `${form}-${hex(4)}`, form,
    ...Object.fromEntries(Array.from({ length: items }, (_, i) => [`${prefix}${i + 1}`, likert(4.25 + lean + (i % 7 === 3 ? -0.5 : 0))])) });
  const questionnaire = [...Array.from({ length: 30 }, () => respond('student', 'A', 30, normal(0, 0.3))),
    ...Array.from({ length: 5 }, () => respond('expert', 'B', 60, normal(0.1, 0.2)))];
  const pilot = Array.from({ length: 10 }, () => respond('student', 'A', 30, normal(0, 0.5)));
  const sub = (prefix, start, names, dimension) => names.flatMap((name, k) => Array.from({ length: 5 }, (_, i) =>
    ({ item: `${prefix}${start + 5 * k + i}`, subcharacteristic: name, dimension })));
  const questionnaireMap = [
    ...sub('A', 1, ['Functional completeness', 'Functional correctness', 'Functional appropriateness'], 'Functional Suitability'),
    ...sub('A', 16, ['Learnability', 'Operability', 'User interface aesthetics'], 'Usability'),
    ...sub('B', 1, ['Functional completeness', 'Functional correctness', 'Functional appropriateness'], 'Functional Suitability'),
    ...sub('B', 16, ['Time behaviour', 'Resource utilization'], 'Performance Efficiency'),
    ...sub('B', 26, ['Learnability', 'Operability', 'User interface aesthetics'], 'Usability'),
    ...sub('B', 41, ['Confidentiality', 'Integrity'], 'Security'),
    ...sub('B', 51, ['AI feedback accuracy', 'AI exercise correctness and variety'], 'AI Feature Quality'),
  ];

  // AI ratings by the adviser: pre-deployment (30 explanations, 30 exercises, 10 fallbacks) and audit (30 outputs).
  const aiRow = (round, item, kind, source, mu) => ({ round, item, kind, source,
    clarity: likert(mu), accuracy: likert(mu + 0.2), relevance: likert(mu + 0.1), variety: kind === 'exercise' ? likert(mu - 0.25) : 'NA' });
  const aiRatings = [
    ...Array.from({ length: 30 }, (_, i) => aiRow('pre-deployment', `F${i + 1}`, 'explanation', 'ai', 4.4)),
    ...Array.from({ length: 10 }, (_, i) => aiRow('pre-deployment', `F${31 + i}`, 'explanation', 'fallback', 4.2)),
    ...Array.from({ length: 30 }, (_, i) => aiRow('pre-deployment', `X${i + 1}`, 'exercise', 'ai', 4.3)),
    ...Array.from({ length: 30 }, (_, i) => aiRow('audit', `L${i + 1}`, i < 20 ? 'explanation' : 'exercise', 'ai', 4.35)),
  ];
  return { students, testItems, cta, violations, episodes, questionnaire, questionnaireMap, pilot, aiRatings };
}

const data = generateFakeStudy(seed);
mkdirSync(out, { recursive: true });
const files = { 'students.csv': data.students, 'test-items.csv': data.testItems, 'cta.csv': data.cta, 'violations.csv': data.violations,
  'episodes.csv': data.episodes, 'questionnaire.csv': data.questionnaire, 'synthetic-questionnaire-map.csv': data.questionnaireMap,
  'pilot.csv': data.pilot, 'ai-ratings.csv': data.aiRatings };
for (const [file, rows] of Object.entries(files)) writeFileSync(join(out, file), toCsv(rows));
writeFileSync(join(out, 'README.txt'), 'SYNTHETIC DATA generated by scripts/generate-fake-study-data.js. Not research data.\n');
console.log(`Wrote synthetic study data (seed "${seed}") to ${out}.`);
