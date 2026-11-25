import { createHash } from 'node:crypto';
import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { assessResponse } from '../domain/diagnostics/assess-response.js';
import { VIOLATION_IDENTIFIERS } from '../domain/diagnostics/rule-violation-identifier.js';
import { MISCONCEPTION_TITLES } from '../config/misconception-titles.js';
import { APPLICABLE, DESCRIPTORS, EXPECTED_RATERS, RUBRIC_VERSION, SCALE } from './rating-rubric.js';

// The adviser's AI Output Quality rating sample (2026-11-25): 30 AI feedback explanations, three per
// misconception (10 rule violations), rated on Clarity, Accuracy and Relevance (AOQS rubric).
// AI is used only for feedback explanations: the AI-generated exercises were removed from the
// system (author decision 2026-11-25), so exercises are no longer rated.
// Every explanation is a real one, delivered by the app's own feedback service and logged in
// feedback_request_logs: explanations already logged are reused; missing ones are produced by
// submitting a representative wrong answer to a practice exercise and requesting its explanation
// (scripts/build-ai-rating-sample.js).
export const EXPLANATIONS_PER_MISCONCEPTION = 3;
export const RATED_PROMPT_VERSION = 'feedback-prompt-v4';   // as deployed (render.yaml FEEDBACK_PROMPT_VERSION=v4)
export const AI_EXERCISE_VERSION_PREFIX = 'ai-rule-validated-';
export const CONNECTIVES = Object.freeze(['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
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

// Every single-step mistake on one practice exercise that the diagnostic engine reports as
// exactly one violation: the student answers every other step correctly and this one wrongly.
export function wrongAnswerCases(exercise) {
  const ast = parseFormula(exercise.formula);
  const evaluation = evaluateFormula(ast, exercise.variableAssignment);
  const steps = Object.entries(evaluation.nodes).filter(([, node]) => node.type !== 'variable');
  const out = [];
  for (const [wrongPath] of steps) {
    const intermediateValues = steps.filter(([path]) => path !== '/')
      .map(([operationPath, node]) => ({ operationPath, value: String(operationPath === wrongPath ? !node.value : node.value) }));
    const response = { finalValue: String(wrongPath === '/' ? !evaluation.correctValue : evaluation.correctValue), intermediateValues };
    const { diagnostic } = assessResponse(ast, exercise.variableAssignment, response);
    if (diagnostic.violations?.length !== 1) continue;
    out.push({ exerciseId: exercise.id, version: exercise.version, formula: exercise.formula, variableAssignment: exercise.variableAssignment,
      level: exercise.difficultyLevel, connective: exercise.targetConnective, response, position: wrongPath === '/' ? 'final' : 'intermediate',
      violation: diagnostic.violations[0], violationIdentifier: diagnostic.violations[0].violationIdentifier });
  }
  return out;
}

// Plans the sample. existing: logged explanations ({ logId, exerciseId, exerciseVersion, formula,
// variableAssignment, level, connective, response, violation, violationIdentifier, explanation,
// outcome, promptVersion, requestedAt }). Eligible: an AI-generated explanation (outcome
// 'generated') with the deployed prompt, on an exercise that is not an AI-generated one. Up to
// three per misconception, distinct exercises first. The rest are to be generated from wrong-answer
// cases on active practice exercises (distinct exercises, then levels, then step positions),
// ranked with spares in case a request falls back.
export function planRatingSample({ existing = [], practiceExercises = [], seed, perIdentifier = EXPLANATIONS_PER_MISCONCEPTION, spares = 4 }) {
  const random = seededRandom(`${seed}:plan`);
  const candidates = practiceExercises.flatMap(wrongAnswerCases);
  const reused = [], generate = [], shortfall = [];
  for (const identifier of VIOLATION_IDENTIFIERS) {
    const eligible = existing.filter(e => e.violationIdentifier === identifier && e.outcome === 'generated' && e.explanation?.trim()
      && e.promptVersion === RATED_PROMPT_VERSION && !String(e.exerciseVersion).startsWith(AI_EXERCISE_VERSION_PREFIX))
      .sort((a, b) => String(a.requestedAt).localeCompare(String(b.requestedAt)) || String(a.logId).localeCompare(String(b.logId)));
    const picked = [];
    for (const e of eligible) if (picked.length < perIdentifier && !picked.some(p => p.exerciseId === e.exerciseId)) picked.push(e);
    reused.push(...picked);
    const need = perIdentifier - picked.length;
    if (!need) continue;
    const pool = shuffled(candidates.filter(c => c.violationIdentifier === identifier && !picked.some(p => p.exerciseId === c.exerciseId)), random);
    const ranked = [];
    while (pool.length && ranked.length < need + spares) {
      const score = c => (ranked.some(r => r.exerciseId === c.exerciseId) ? 0 : 4) + (ranked.some(r => r.level === c.level) ? 0 : 2)
        + (ranked.some(r => r.position === c.position) ? 0 : 1);
      const best = pool.reduce((b, c) => (score(c) > score(b) ? c : b));
      ranked.push(best); pool.splice(pool.indexOf(best), 1);
    }
    if (ranked.length < need) shortfall.push(`${identifier}: ${ranked.length} cases for ${need} needed`);
    generate.push({ identifier, need, candidates: ranked });
  }
  return { reused, generate, shortfall };
}

const tf = v => (v === true || v === 'true' ? 'T' : v === false || v === 'false' ? 'F' : '(none)');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const values = assignment => Object.entries(assignment).map(([k, v]) => `${k} = ${tf(v)}`).join(', ');

// The steps the student answered, with the correct value of each and the wrong one marked.
export function answeredSteps(item) {
  const evaluation = evaluateFormula(parseFormula(item.formula), item.variableAssignment);
  const given = new Map((item.response?.intermediateValues ?? []).map(s => [s.operationPath, s.value]));
  return Object.entries(evaluation.nodes).filter(([, node]) => node.type !== 'variable').map(([path, node]) => {
    const answer = path === '/' ? item.response?.finalValue : given.get(path);
    return { path, subformula: node.subformula, final: path === '/', answer: tf(answer), correct: tf(node.value), wrong: tf(answer) !== tf(node.value) };
  });
}

// The rater packet (printable HTML), the rating sheet (CSV, the header score-rating-sample.js
// reads) and the key (traceability: which log each item is; not needed by the rater).
export function buildRatingPacket({ items, seed, generatedAt, model, promptVersion }) {
  if (items.length !== EXPLANATIONS_PER_MISCONCEPTION * VIOLATION_IDENTIFIERS.length) throw new Error(`A sample needs ${EXPLANATIONS_PER_MISCONCEPTION * VIOLATION_IDENTIFIERS.length} explanations; got ${items.length}.`);
  if (items.some(i => !i.explanation?.trim())) throw new Error('Every item needs its logged explanation.');
  const ordered = shuffled(items, seededRandom(`${seed}:order`)).map((item, i) => ({ itemId: `E${String(i + 1).padStart(2, '0')}`, ...item }));
  const criteria = APPLICABLE.explanation;
  const label = c => c[0].toUpperCase() + c.slice(1);
  const card = item => {
    const steps = answeredSteps(item);
    return `<section class="item"><h2>${item.itemId}</h2>
<table class="facts"><tr><th>Exercise</th><td><span class="formula">${esc(steps.find(s => s.final).subformula)}</span> with ${esc(values(item.variableAssignment))}<br><span class="small">${esc(item.connective)}, level ${item.level}</span></td></tr>
<tr><th>Student's answer</th><td><table class="steps"><thead><tr><th>Step</th><th>Student</th><th>Correct</th></tr></thead><tbody>
${steps.map(s => `<tr${s.wrong ? ' class="wrong"' : ''}><td><span class="formula">${esc(s.subformula)}</span>${s.final ? ' (final answer)' : ''}</td><td>${s.answer}${s.wrong ? ' ✗' : ''}</td><td>${s.correct}</td></tr>`).join('\n')}
</tbody></table></td></tr>
<tr><th>Detected error</th><td><b>${esc(item.violationIdentifier)}</b>: ${esc(MISCONCEPTION_TITLES[item.violationIdentifier] ?? '')} <span class="small">(at <span class="formula">${esc(item.violation.evidence.subformula)}</span>)</span></td></tr>
<tr><th>Explanation shown</th><td class="explanation">${esc(item.explanation)}</td></tr></table>
<table class="rating"><tr>${criteria.map(c => `<th>${label(c)} (1-5)</th>`).join('')}<th class="notes">Notes</th></tr><tr>${criteria.map(() => '<td class="box"></td>').join('')}<td class="notes"></td></tr></table>
</section>`;
  };
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>AI Output Quality rating sample</title>
<style>
@page { size: A4; margin: 16mm 14mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; color: #000; background: #fff; line-height: 1.35; margin: 0 auto; max-width: 190mm; padding: 8mm 0; }
h1 { font-size: 16pt; margin: 0 0 4mm; } h2 { font-size: 12pt; margin: 0 0 2mm; }
.small { font-size: 9pt; } .formula { font-family: "Courier New", monospace; font-weight: bold; }
table { border-collapse: collapse; width: 100%; }
.facts th { text-align: left; vertical-align: top; width: 32mm; padding: 1.5mm 2mm 1.5mm 0; font-weight: bold; }
.facts td { padding: 1.5mm 0; vertical-align: top; }
.steps { width: auto; } .steps th, .steps td { border: 1px solid #000; padding: 1mm 2.5mm; text-align: left; font-size: 9.5pt; }
.steps tr.wrong td { font-weight: bold; }
.explanation { border-left: 2px solid #000; padding-left: 3mm !important; font-style: italic; }
.rating { margin-top: 2.5mm; } .rating th, .rating td { border: 1px solid #000; padding: 1.5mm 2mm; text-align: center; font-size: 9.5pt; }
.rating td.box { height: 9mm; width: 24mm; } .rating .notes { width: auto; }
.item { border-top: 1.5px solid #000; padding-top: 3mm; margin-top: 5mm; page-break-inside: avoid; break-inside: avoid; }
.intro p, .intro li { margin: 1.2mm 0; }
</style></head><body>
<div class="intro"><h1>AI Output Quality rating sample</h1>
<p>${items.length} AI-generated feedback explanations (items E01 to E${String(items.length).padStart(2, '0')}), three for each of the ten errors the rule engine detects. Each item shows a practice exercise, the student's answer step by step (the wrong step in bold), the error the rule engine detected, and the explanation the student was shown.</p>
<p>Rate each explanation on the three criteria below, from 1 (strongly disagree) to 5 (strongly agree), in the boxes and in <b>rating-sheet.csv</b> (rater code R1). Variety applies only to exercises, so it is left as NA.</p>
<ul>${criteria.map(c => `<li><b>${label(c)}:</b> ${esc(DESCRIPTORS.explanation[c])}</li>`).join('')}</ul>
<p class="small">Rubric ${esc(RUBRIC_VERSION)}; scale ${SCALE.join('-')}; ${EXPECTED_RATERS} rater. Explanations by ${esc(model)} with ${esc(promptVersion)}, delivered through the app's feedback service and logged. Sample built ${esc(generatedAt.slice(0, 10))}.</p></div>
${ordered.map(card).join('\n')}
</body></html>
`;
  const csv = ['rater,item,clarity,accuracy,relevance,variety', ...ordered.map(i => `,${i.itemId},,,,NA`)].join('\n') + '\n';
  const key = { sampleId: 'ai-rating-sample', seed, rubricVersion: RUBRIC_VERSION, expectedRaters: EXPECTED_RATERS, generatedAt, model, promptVersion,
    note: 'Traceability only: which logged explanation each item is. All items are AI-generated explanations.',
    items: Object.fromEntries(ordered.map(i => [i.itemId, { kind: 'explanation', source: 'ai', violationIdentifier: i.violationIdentifier,
      connective: i.connective, level: i.level, exerciseVersion: i.exerciseVersion ?? i.version, feedbackLogId: i.logId, origin: i.origin }])) };
  return { html, csv, key, ordered };
}

// Requests the missing explanations through the app's own services: for each planned case,
// submit the wrong answer (assessmentService.submit, as POST /exercises/:id/attempts does) and
// request its explanation (feedbackService.explainAttempt, as POST /attempts/:id/explanation
// does), which logs it in feedback_request_logs. Tries spare cases when a request falls back.
export async function requestMissingExplanations({ plan, assessmentService, feedbackService, studentId, log = () => {} }) {
  const results = [];
  for (const g of plan.generate) {
    let got = 0;
    for (const c of g.candidates) {
      if (got === g.need) break;
      const saved = await assessmentService.submit({ studentId, exerciseId: c.exerciseId, response: c.response });
      const result = await feedbackService.explainAttempt({ attemptId: saved.attemptId, studentId });
      results.push({ identifier: g.identifier, exerciseId: c.exerciseId, attemptId: saved.attemptId, status: result.status });
      log(g.identifier, c, result.status);
      if (result.status === 'generated') got++;
    }
  }
  return results;
}

// Logged explanations with what the packet needs: the exercise, the student's response, and the
// evidence of the explained violation (violation_records). Read only.
export async function loadLoggedExplanations(pool) {
  const { rows } = await pool.query(`SELECT f.id AS "logId", f.attempt_id AS "attemptId", f.violation_identifier AS "violationIdentifier",
      f.outcome, f.prompt_version AS "promptVersion", f.model, f.explanation, f.requested_at::text AS "requestedAt", a.submitted_response AS response,
      e.id AS "exerciseId", e.version AS "exerciseVersion", e.formula, e.variable_assignment AS "variableAssignment",
      e.target_connective AS connective, e.difficulty_level AS level,
      (SELECT v.evidence FROM violation_records v WHERE v.attempt_id = a.id AND v.violation_identifier = f.violation_identifier ORDER BY v.id LIMIT 1) AS evidence
    FROM feedback_request_logs f JOIN attempts a ON a.id = f.attempt_id JOIN exercises e ON e.id = a.exercise_id
    WHERE f.violation_identifier IS NOT NULL ORDER BY f.requested_at, f.id`);
  return rows.filter(r => r.evidence).map(r => ({ ...r, violation: { violationIdentifier: r.violationIdentifier, evidence: r.evidence },
    connective: r.connective ?? connectiveOf(r.violationIdentifier) }));
}
