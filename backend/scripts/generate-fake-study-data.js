// SYNTHETIC data for exercising scripts/analyze-study.js. Never research data.
//   node scripts/generate-fake-study-data.js --out DIR [--seed TEXT]
// Writes an export-format folder (students.csv, test-items.csv, cta_responses.csv, violations.csv,
// episodes.csv, timings.csv, test-flags.csv, test-violations.csv, mastery.csv) plus questionnaire.csv, synthetic-questionnaire-map.csv
// and ai-ratings.csv. 35 accounts: 2 flagged test accounts and 33 participants, of whom one
// misses the post-test and two have no CTA, leaving 30
// complete datasets. The test forms reuse the real 15-item v5 structure (connective, level and steps
// per position: 10 Level 2 items, then 5 Level 3 items; 3 per connective); scores come from a Rasch
// model with pre about 45% and post about 65%, the Level 3 items harder.
// The questionnaire map is invented for the demo; the real one comes from the instrument.
// Effort screening (thresholds 3 s + 1 s per step): participants 7 and 12 rapid-guess five
// post-test items (RTE 0.67) and participant 20 gives the same post-test answer
// throughout, so three participants are flagged. CTA (ordered multiple choice, docs/cta-ordered-choice-v2.json):
// participant 9 always picks the first displayed option and participant 14 answers four questions
// in 2 s (CTA RTE 0.67), so two participants are CTA-flagged.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { parseFormula } from '../src/domain/logic/formula-parser.js';
import { testFormV5, TEST_FORM_V5_ITEMS } from '../src/config/test-items-v5.js';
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

  // The real form structure (pretest-v5 / posttest-v5): positions 1-10 Level 2, 11-15 Level 3.
  const v1 = JSON.parse(readFileSync(new URL('../../docs/published-test-sets.json', import.meta.url), 'utf8'));
  // Intermediate steps per item (operations below the root), as the export gives them.
  const ops = node => (node.type === 'variable' ? 0 : 1 + (node.type === 'negation' ? ops(node.operand) : ops(node.left) + ops(node.right)));
  const shape = kind => testFormV5(kind, v1).map(i => ({ connective: parseFormula(i.formula).type, level: i.level, steps: ops(parseFormula(i.formula)) - 1 }));
  const form = { pretest: shape('pretest'), posttest: shape('posttest') };
  const N = TEST_FORM_V5_ITEMS;
  const difficulty = Array.from({ length: N }, (_, i) => normal(i < 10 ? -0.25 : 0.8, 0.5));

  const students = [], testItems = [], ctaResponses = [], violations = [], episodes = [], timings = [], testFlags = [], testViolations = [], mastery = [];
  // Test-phase mistakes and mastery are derived from the answers above without further random draws
  // (one mistake code per wrong item, alternating between its connective's two codes; mastered when
  // at least 2 of a connective's 3 post-test items are right), so every other number is unchanged.
  const codesOf = c => VIOLATION_IDENTIFIERS.filter(id => ({ NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' })[id.split('_')[0]] === c);
  const testMistakes = (pseudonym, kind, answers) => {
    const counts = new Map();
    answers.forEach((ok, i) => { if (!ok) { const id = codesOf(form[kind][i].connective)[i % 2]; counts.set(id, (counts.get(id) ?? 0) + 1); } });
    for (const [id, count] of [...counts].sort()) testViolations.push({ pseudonym, kind, testSetId: `${kind}-v5`, violationIdentifier: id, connective: form[kind].find(x => codesOf(x.connective).includes(id)).connective, count });
  };
  const ctaContent = JSON.parse(readFileSync(new URL('../../docs/cta-ordered-choice-v2.json', import.meta.url), 'utf8'));
  const itemTime = (mean, sd) => Math.round(Math.exp(normal(Math.log(mean), sd)));
  const timeTest = (pseudonym, kind, rapid = () => false, mean = 25000) => {
    for (let i = 0; i < N; i++) {
      const activeMs = rapid(i) ? 700 + Math.floor(rand() * 600) : itemTime(mean, 0.45);
      timings.push({ pseudonym, kind, testSetId: `${kind}-v5`, position: i + 1, activeMs, firstAnswerMs: Math.round(activeMs * (0.4 + rand() * 0.4)), answerChanges: rand() < 0.15 ? 1 : 0 });
    }
  };
  for (let n = 1; n <= 35; n++) {
    const pseudonym = `S-${hex(12)}`, testAccount = n > 33;
    const theta = normal(0, 1), growth = normal(0.85, 0.35), thetaPost = theta + growth;
    const answer = (kind, th) => form[kind].map(({ connective, level, steps }, i) => {
      const correct = rand() < 1 / (1 + Math.exp(-(th - difficulty[i])));
      testItems.push({ pseudonym, kind, testSetId: `${kind}-v5`, position: i + 1, connective, level, steps, isCorrect: correct });
      return correct;
    });
    const pre = answer('pretest', theta);
    const post = n === 31 ? null : answer('posttest', thetaPost);       // participant 31 left before the post-test
    testMistakes(pseudonym, 'pretest', pre);
    if (post) {
      testMistakes(pseudonym, 'posttest', post);
      for (const c of ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']) {
        mastery.push({ pseudonym, connective: c, mastered: form.posttest.filter((x, i) => x.connective === c && post[i]).length >= 2 });
      }
    }
    timeTest(pseudonym, 'pretest');
    testFlags.push({ pseudonym, kind: 'pretest', testSetId: 'pretest-v5', items: N, allSame: false, alternating: false });
    if (post) {
      timeTest(pseudonym, 'posttest', i => (n === 7 || n === 12) && i < 5);
      testFlags.push({ pseudonym, kind: 'posttest', testSetId: 'posttest-v5', items: N, allSame: n === 20, alternating: false });
    }
    if (n !== 32 && n !== 33 && post) {                                 // participants 32 and 33 never reached the CTA
      const truePct = clamp(42 + 8 * thetaPost + 22 * growth + normal(0, 7), 0, 100);
      const attempt = `C-${hex(12)}`;
      let i = 0;
      for (const task of ctaContent.tasks) for (const q of task.questions) {
        const shown = [...q.options].sort(() => rand() - 0.5);          // this student's option order
        const position = n === 9 ? 1 : 1 + Math.floor(rand() * 4);
        const level = n === 9 ? shown[0].level : clamp(Math.round(1 + 3 * truePct / 100 + normal(0, 0.8)), 1, 4);
        const option = n === 9 ? shown[0] : q.options.find(o => o.level === level);
        const seconds = n === 14 && i < 4 ? 2 : Math.round(itemTime(25000, 0.5) / 100) / 10;
        ctaResponses.push({ pseudonym, attempt, instrumentId: ctaContent.id, reviewStatus: 'author-reviewed', task: task.taskType, questionId: q.id,
          criterion: q.criterion, optionId: option.id, level: option.level, displayedPosition: n === 9 ? 1 : shown.indexOf(option) + 1 || position, seconds });
        i++;
      }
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
      pretestCorrect: pre.filter(Boolean).length, pretestTotal: N, posttestCorrect: post ? post.filter(Boolean).length : '', posttestTotal: post ? N : '',
      sessions: 1, sessionMinutes: Math.round((150 + normal(15, 12)) * 10) / 10, practiceSessions: 1, testsInOneSession: Boolean(post),
      distinctExercises: Math.round(practiceAttempts * (0.55 + rand() * 0.25)), testAccount });
  }

  // Questionnaires: 30 student responses (A1-A30) and 3 expert responses (B1-B60).
  const respond = (form, prefix, items, lean) => ({ respondent: `${form}-${hex(4)}`, form,
    ...Object.fromEntries(Array.from({ length: items }, (_, i) => [`${prefix}${i + 1}`, likert(4.25 + lean + (i % 7 === 3 ? -0.5 : 0))])) });
  const questionnaire = [...Array.from({ length: 30 }, () => respond('student', 'A', 30, normal(0, 0.3))),
    ...Array.from({ length: 3 }, () => respond('expert', 'B', 60, normal(0.1, 0.2)))];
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
  return { students, testItems, ctaResponses, violations, episodes, timings, testFlags, testViolations, mastery, questionnaire, questionnaireMap, aiRatings };
}

const data = generateFakeStudy(seed);
mkdirSync(out, { recursive: true });
const files = { 'students.csv': data.students, 'test-items.csv': data.testItems, 'cta_responses.csv': data.ctaResponses, 'violations.csv': data.violations,
  'episodes.csv': data.episodes, 'timings.csv': data.timings, 'test-flags.csv': data.testFlags, 'test-violations.csv': data.testViolations, 'mastery.csv': data.mastery, 'questionnaire.csv': data.questionnaire, 'synthetic-questionnaire-map.csv': data.questionnaireMap,
  'ai-ratings.csv': data.aiRatings };
for (const [file, rows] of Object.entries(files)) writeFileSync(join(out, file), toCsv(rows));
writeFileSync(join(out, 'README.txt'), 'SYNTHETIC DATA generated by scripts/generate-fake-study-data.js. Not research data.\n');
console.log(`Wrote synthetic study data (seed "${seed}") to ${out}.`);
