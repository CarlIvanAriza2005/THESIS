// Builds the AI Output Quality rating packet: 30 AI explanations (3 per misconception),
// the 10 fallback explanations (blinded among them), and 30 AI exercises (6 per connective).
//   node --env-file=.env scripts/build-rating-sample.js [--plan] [--sample-id ID] [--seed S]
//   node --env-file=.env scripts/build-rating-sample.js --write --sample-id ID [--seed S]
// --plan (default): no OpenAI calls, no writes. Reads the exercise catalog in a READ ONLY
// transaction and prints the cases, the exercise supply, and the calls --write would make.
// --write: generates the 30 explanations with the deployed configuration (gpt-5-mini,
// feedback-prompt-v4, the same service validation students get), then writes
// docs/rating-sample/<ID>/ (rater-packet.md, rating-sheet.csv, key.json). Refuses if
// fewer than 6 AI exercises exist for any connective, if OPENAI_API_KEY is missing,
// if the folder exists, or if any explanation still fails after one retry (then
// nothing is written). key.json reveals which explanations are AI: keep it from raters.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { selectExplanationCases, collectAIExercises, buildPacket, EXPLANATIONS_PER_MISCONCEPTION, EXERCISES_PER_CONNECTIVE } from '../src/analysis/rating-sample.js';
import { createAIFeedbackService } from '../src/application/services/ai-feedback.service.js';
import { OpenAIProvider } from '../src/integrations/ai/providers/openai-provider.js';
import { buildFeedbackPrompt } from '../src/integrations/ai/prompts/index.js';
import { VIOLATION_IDENTIFIERS } from '../src/domain/diagnostics/rule-violation-identifier.js';

const args = process.argv.slice(2);
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
const valued = ['--sample-id', '--seed'];
const unknown = args.filter((a, i) => !['--plan', '--write', ...valued].includes(a) && !valued.includes(args[i - 1]));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
if (args.includes('--plan') && args.includes('--write')) throw new Error('Choose --plan or --write, not both.');
const write = args.includes('--write');
const sampleId = valueOf('--sample-id') ?? 'plan-only';
if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(sampleId)) throw new Error('--sample-id must be 3-41 lowercase letters, digits or hyphens.');
if (write && sampleId === 'plan-only') throw new Error('--write needs --sample-id.');
const seed = valueOf('--seed') ?? sampleId;
const outDir = new URL(`../../docs/rating-sample/${sampleId}/`, import.meta.url);

const where = (() => { const u = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset'); return `${u.hostname}/${u.pathname.slice(1)}`; })();
const cases = selectExplanationCases({ seed });
const pool = createPool();
let supply;
try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    supply = await collectAIExercises(client, { seed });
  } finally { await client.query('ROLLBACK'); client.release(); }
} finally { await pool.end(); }

console.log(`Mode: ${write ? 'WRITE' : 'plan (no OpenAI calls, no writes)'}. Catalog: ${where}. Sample: ${sampleId}, seed "${seed}".`);
console.log(`\nAI explanation cases (${cases.length}: ${EXPLANATIONS_PER_MISCONCEPTION} per misconception, from practice templates only):`);
for (const c of cases) {
  console.log(`  ${c.caseId} ${c.violationIdentifier.padEnd(28)} ${c.templateId.padEnd(7)} L${c.level} ${c.position.padEnd(12)} ` +
    `${c.formula}  ${Object.entries(c.variableAssignment).map(([k, v]) => `${k}=${v ? 'T' : 'F'}`).join(' ')}  step ${c.violation.evidence.subformula}`);
}
console.log(`\nFallback explanations: ${VIOLATION_IDENTIFIERS.length} (one per misconception), shuffled among the AI explanations; source only in key.json.`);
console.log(`\nAI exercises (ai-rule-validated-v2 with a passed generation log, reserved test items excluded): need ${EXERCISES_PER_CONNECTIVE} per connective.`);
for (const [connective, n] of Object.entries(supply.available)) console.log(`  ${connective.padEnd(14)} ${String(n).padStart(3)} available`);
console.log(`  Comparison bank for Variety: ${supply.bankSize} non-AI, non-reserved exercises.`);
console.log(supply.shortfall.length ? `  SHORTFALL: ${supply.shortfall.join('; ')}. Run the AI batch first; --write will refuse.`
  : `  Sample: ${supply.sample.length} exercises.`);
console.log(`\nPaid calls with --write: ${cases.length} explanations via gpt-5-mini (${buildFeedbackPrompt(cases[0].violation).version}), ` +
  `normally ${cases.length} requests; at most ${cases.length * 4} (the provider retries an over-long reply once, and the script retries a failed case once).`);
console.log(`Output with --write: docs/rating-sample/${sampleId}/ (rater-packet.md, rating-sheet.csv, key.json)`);

if (write) {
  if (supply.shortfall.length) throw new Error(`Not enough AI exercises: ${supply.shortfall.join('; ')}.`);
  if (!process.env.OPENAI_API_KEY?.trim()) throw new Error('OPENAI_API_KEY is not set.');
  if (existsSync(outDir)) throw new Error(`docs/rating-sample/${sampleId}/ already exists; choose a new --sample-id.`);
  const provider = new OpenAIProvider();
  // Same service validation students get, with no fallback so a failure is visible.
  const service = createAIFeedbackService({ provider, reviewedFeedback: {}, promptVersion: 'v4' });
  const generate = async c => (await service.explainDiagnostic({ violations: [c.violation] })).explanation;
  const generated = [];
  for (const c of cases) {
    const explanation = (await generate(c)) ?? (await generate(c));
    generated.push({ caseId: c.caseId, explanation });
    console.log(`  ${c.caseId} ${explanation ? 'generated' : 'FAILED'}`);
  }
  const failed = generated.filter(g => !g.explanation).map(g => g.caseId);
  if (failed.length) throw new Error(`No usable explanation for ${failed.join(', ')} after a retry; nothing written. Rerun later.`);
  const packet = buildPacket({ sampleId, seed, cases, generated, exercises: supply.sample, comparison: supply.comparison,
    model: provider.model, promptVersion: buildFeedbackPrompt(cases[0].violation).version, generatedAt: new Date().toISOString() });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(new URL('rater-packet.md', outDir), packet.markdown);
  writeFileSync(new URL('rating-sheet.csv', outDir), packet.csv);
  writeFileSync(new URL('key.json', outDir), JSON.stringify(packet.key, null, 2) + '\n');
  console.log(`\nWrote docs/rating-sample/${sampleId}/. Give raters rater-packet.md and rating-sheet.csv only.`);
}
