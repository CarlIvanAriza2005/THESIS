import { createHash } from 'node:crypto';
import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { assessResponse } from '../domain/diagnostics/assess-response.js';
import { variablesOf } from '../domain/logic/reservation-identity.js';
import { VIOLATION_IDENTIFIERS } from '../domain/diagnostics/rule-violation-identifier.js';
import { EXERCISE_TEMPLATES, isPracticeTemplate } from '../config/exercise-templates.js';
import { loadReservations, matchesReservation } from '../persistence/test-item-reservations.js';
import { AUTHOR_REVIEWED_FEEDBACK, FALLBACK_VERSION } from '../config/reviewed-feedback.js';
import { APPLICABLE, DESCRIPTORS, EXPECTED_RATERS, RUBRIC_VERSION, EXERCISE_WORDING_STATUS } from './rating-rubric.js';

export const CONNECTIVES = Object.freeze(['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
export const EXPLANATIONS_PER_MISCONCEPTION = 3;   // 10 misconceptions x 3 = 30 AI explanations
export const EXERCISES_PER_CONNECTIVE = 6;         // 5 connectives x 6 = 30 AI exercises
export const AI_EXERCISE_VERSION = 'ai-rule-validated-v2';
const PREFIX = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };
export const connectiveOf = identifier => PREFIX[identifier.split('_')[0]];

// Deterministic randomness from a seed string, so a sample can be rebuilt exactly.
export function seededRandom(seed) {
  let a = createHash('sha256').update(String(seed)).digest().readUInt32LE(0);
  return () => {   // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Every assignment of the given variables, all true first. (annotation-checks.js has the
// same helper, but src/ must not import it; see tests/unit/template-annotations.test.js.)
const allAssignments = names => Array.from({ length: 2 ** names.length }, (_, mask) =>
  Object.fromEntries(names.map((name, i) => [name, !((mask >> (names.length - 1 - i)) & 1)])));

// Every single-step mistake on every practice template that the diagnostic engine
// reports as exactly one violation: the student answers every other step correctly
// and gets this one step wrong. Practice templates exclude every C1 test overlap.
export function explanationCandidates(templates = EXERCISE_TEMPLATES) {
  const out = [];
  for (const template of templates.filter(t => isPracticeTemplate(t.id))) {
    const ast = parseFormula(template.formula);
    for (const assignment of allAssignments(variablesOf(ast))) {
      const evaluation = evaluateFormula(ast, assignment);
      const steps = Object.entries(evaluation.nodes).filter(([, node]) => node.type !== 'variable');
      for (const [wrongPath] of steps) {
        const intermediateValues = steps.filter(([path]) => path !== '/')
          .map(([operationPath, node]) => ({ operationPath, value: String(operationPath === wrongPath ? !node.value : node.value) }));
        const finalValue = String(wrongPath === '/' ? !evaluation.correctValue : evaluation.correctValue);
        const response = { finalValue, intermediateValues };
        const { diagnostic } = assessResponse(ast, assignment, response);
        if (diagnostic.violations?.length !== 1) continue;
        out.push({ templateId: template.id, level: template.difficulty, formula: template.formula, variableAssignment: assignment,
          response, position: wrongPath === '/' ? 'final' : 'intermediate', violation: diagnostic.violations[0],
          violationIdentifier: diagnostic.violations[0].violationIdentifier });
      }
    }
  }
  return out;
}

// Picks `perIdentifier` cases for each of the ten misconceptions, preferring a new
// template, then a new level, then a new step position, in seeded order.
export function selectExplanationCases({ seed, perIdentifier = EXPLANATIONS_PER_MISCONCEPTION, candidates = explanationCandidates() }) {
  const random = seededRandom(`${seed}:explanations`);
  const cases = [];
  for (const identifier of VIOLATION_IDENTIFIERS) {
    const pool = shuffled(candidates.filter(c => c.violationIdentifier === identifier), random);
    if (pool.length < perIdentifier) throw new Error(`Only ${pool.length} cases exist for ${identifier}; need ${perIdentifier}.`);
    const picked = [];
    while (picked.length < perIdentifier) {
      const score = c => (picked.some(p => p.templateId === c.templateId) ? 0 : 4) + (picked.some(p => p.level === c.level) ? 0 : 2)
        + (picked.some(p => p.position === c.position) ? 0 : 1);
      const rest = pool.filter(c => !picked.includes(c));
      picked.push(rest.reduce((best, c) => (score(c) > score(best) ? c : best)));
    }
    cases.push(...picked);
  }
  return cases.map((c, i) => ({ caseId: `C${String(i + 1).padStart(2, '0')}`, connective: connectiveOf(c.violationIdentifier), ...c }));
}

// Reads the AI exercise pool and the comparison bank inside the caller's READ ONLY
// transaction. AI exercises: ai-rule-validated-v2 rows with a passed generation log,
// excluding reserved test items. Bank: every other non-reserved exercise.
export async function collectAIExercises(client, { seed, perConnective = EXERCISES_PER_CONNECTIVE }) {
  const reservations = await loadReservations(client);
  const rows = (await client.query(`SELECT e.id, e.version, e.formula, e.variable_assignment AS "variableAssignment",
      e.correct_value AS "correctValue", e.target_connective AS connective, e.difficulty_level AS level,
      EXISTS (SELECT 1 FROM ai_generation_logs g WHERE g.exercise_id = e.id AND g.kind = 'exercise' AND g.validation_status = 'passed') AS "aiLogged"
    FROM exercises e WHERE e.retired_at IS NULL ORDER BY e.id`)).rows.filter(r => !matchesReservation(reservations, r));   // retired items are not practice
  const ai = rows.filter(r => r.version === AI_EXERCISE_VERSION && r.aiLogged);
  const bank = rows.filter(r => r.version !== AI_EXERCISE_VERSION);
  const random = seededRandom(`${seed}:exercises`);
  const available = {}, sample = [], shortfall = [];
  for (const connective of CONNECTIVES) {
    const pool = shuffled(ai.filter(r => r.connective === connective), random);
    available[connective] = pool.length;
    if (pool.length < perConnective) { shortfall.push(`${connective}: ${pool.length} of ${perConnective}`); continue; }
    // Round-robin over levels so each connective spreads across the levels it has.
    const byLevel = [1, 2, 3].map(level => pool.filter(r => r.level === level)).filter(l => l.length);
    const picked = [];
    for (let i = 0; picked.length < perConnective; i += 1) {
      const list = byLevel[i % byLevel.length];
      if (list.length) picked.push(list.shift());
    }
    sample.push(...picked);
  }
  const comparison = {};
  for (const r of sample) {
    const key = `${r.connective}-${r.level}`;
    comparison[key] ??= [...new Set(bank.filter(b => b.connective === r.connective && b.level === r.level).map(b => b.formula))].sort();
  }
  return { available, sample, shortfall, comparison, bankSize: bank.length };
}

const tf = value => (value ? 'T' : 'F');
const showAssignment = a => Object.entries(a).map(([k, v]) => `${k} = ${tf(v)}`).join(', ');
const showAnswer = value => (value === 'true' || value === true ? 'true' : 'false');

// Builds the rater packet. Explanation items (AI and the ten fallbacks, each fallback
// shown in the context of one case of its misconception) are shuffled together and
// labelled F01..; their source is recorded only in the key. Exercises are X01...
export function buildPacket({ sampleId, seed, cases, generated, exercises, comparison, model, promptVersion, generatedAt }) {
  const random = seededRandom(`${seed}:packet`);
  const explanationText = new Map(generated.map(g => [g.caseId, g.explanation]));
  if (cases.some(c => !explanationText.get(c.caseId))) throw new Error('Every case needs a generated explanation.');
  const contextFor = identifier => cases.find(c => c.violationIdentifier === identifier);
  const explanationItems = shuffled([
    ...cases.map(c => ({ source: 'ai', case: c, text: explanationText.get(c.caseId) })),
    ...VIOLATION_IDENTIFIERS.map(identifier => ({ source: 'fallback', case: contextFor(identifier), text: AUTHOR_REVIEWED_FEEDBACK[identifier] })),
  ], random).map((item, i) => ({ itemId: `F${String(i + 1).padStart(2, '0')}`, ...item }));
  const exerciseItems = shuffled(exercises, random).map((e, i) => ({ itemId: `X${String(i + 1).padStart(2, '0')}`, exercise: e }));

  const md = [`# AI Output Quality rating packet (${sampleId})`, '',
    `Rubric ${RUBRIC_VERSION}. Rate every item on each listed criterion from 1 (strongly disagree) to 5 (strongly agree)${EXPECTED_RATERS > 1 ? ', on your own, without discussing items with other raters' : ''}. Record ratings in your copy of \`rating-sheet.csv\`: put your rater code (${EXPECTED_RATERS > 1 ? `R1 to R${EXPECTED_RATERS}` : 'R1'}) in the \`rater\` column and leave \`NA\` where a criterion does not apply.`, '',
    '## Criteria', '', '**Explanations (items F01 onward)** are rated on Clarity, Accuracy and Relevance:', '',
    ...APPLICABLE.explanation.map(c => `- **${c[0].toUpperCase()}${c.slice(1)}:** ${DESCRIPTORS.explanation[c]}`), '',
    '**Exercises (items X01 onward)** are rated on all four criteria:', '',
    ...APPLICABLE.exercise.map(c => `- **${c[0].toUpperCase()}${c.slice(1)}:** ${DESCRIPTORS.exercise[c]}`), '',
    '## Part 1: Explanations', '',
    'Each item shows a practice exercise, the one step the student answered wrongly, the error the rule engine detected there, and the explanation the student would see. Every other step was answered correctly.', ''];
  for (const item of explanationItems) {
    const c = item.case, e = c.violation.evidence;
    md.push(`### ${item.itemId}`, '',
      `- Exercise: \`${c.formula}\` with ${showAssignment(c.variableAssignment)}`,
      `- Step answered wrongly: \`${e.subformula}\` (${c.position === 'final' ? 'the final answer' : 'an intermediate step'}), operands ${e.operandValues.map(tf).join(', ')}`,
      `- Student answered: ${showAnswer(e.observedValue)}; correct: ${showAnswer(e.expectedValue)}`,
      `- Detected error: ${c.violationIdentifier} (${c.connective})`, '',
      `> ${item.text}`, '');
  }
  md.push('## Part 2: Exercises', '',
    'Each item shows an AI-generated exercise, its truth values, and the answer computed by the rule engine. For Variety, compare it with the existing question-bank items listed for the same connective and level.', '');
  for (const item of exerciseItems) {
    const x = item.exercise;
    md.push(`### ${item.itemId}`, '',
      `- Exercise: \`${x.formula}\` with ${showAssignment(x.variableAssignment)}`,
      `- Target connective: ${x.connective}; level ${x.level}`,
      `- Correct answer (rule engine): ${showAnswer(x.correctValue)}`,
      `- Existing bank items, same connective and level: ${(comparison[`${x.connective}-${x.level}`] ?? []).map(f => `\`${f}\``).join(', ') || 'none'}`, '');
  }

  const csv = ['rater,item,clarity,accuracy,relevance,variety',
    ...explanationItems.map(i => `,${i.itemId},,,,NA`), ...exerciseItems.map(i => `,${i.itemId},,,,`)].join('\n') + '\n';

  const key = { sampleId, seed, rubricVersion: RUBRIC_VERSION, exerciseWordingStatus: EXERCISE_WORDING_STATUS,
    expectedRaters: EXPECTED_RATERS, generatedAt, model, promptVersion, fallbackVersion: FALLBACK_VERSION,
    note: 'Answer key. Do not give this file to raters: it reveals which explanations are AI-generated.',
    items: {
      ...Object.fromEntries(explanationItems.map(i => [i.itemId, { kind: 'explanation', source: i.source, caseId: i.case.caseId,
        violationIdentifier: i.case.violationIdentifier, connective: i.case.connective, templateId: i.case.templateId, level: i.case.level }])),
      ...Object.fromEntries(exerciseItems.map(i => [i.itemId, { kind: 'exercise', source: 'ai', exerciseId: i.exercise.id,
        connective: i.exercise.connective, level: i.exercise.level }])),
    } };
  return { markdown: md.join('\n'), csv, key };
}
