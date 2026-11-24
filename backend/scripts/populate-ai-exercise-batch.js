// AI exercise variants at Levels 2 and 3 for all five connectives.
//   node --env-file=.env scripts/populate-ai-exercise-batch.js [--plan] [--per-cell N] [--allow-remote]
//   node --env-file=.env scripts/populate-ai-exercise-batch.js --write --run-id LABEL [--per-cell N] [--allow-remote]
// --plan (default): no OpenAI calls and no writes. Reads catalog counts inside a
// READ ONLY transaction and prints the attempts and API calls a run would make.
// --write: one OpenAI call per attempt; stores candidates that pass validation.
// Output goes to docs/ai-exercise-l23-batch/<LABEL>/.
//
// Companion to populate-exercise-batch.js, whose 2026-09-19 Level 1 run is a
// record and is left untouched. Level 1 allows one connective and one distinct
// variable, so binary connectives cannot reach it except in degenerate forms.
//
// Storage goes through the shared storeExerciseCandidate (locks, duplicate checks
// against catalog, manual fixtures and reserved test items, exercises +
// ai_generation_logs rows). Items are rule-validated, not expert-reviewed.
//
// Decision C1 applies, as for templates: a candidate whose formula is identical or
// logically equivalent to any formal test item is rejected, whatever its truth values or
// variable names. Protected: the 60 v1 + v2 + v3 items from the source files (so unpublished v2
// and v3 items count) plus reserved_test_items and test_sets in the database.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { storeExerciseCandidate } from '../src/persistence/store-exercise-candidate.js';
import { OpenAIProvider, AIGenerationError } from '../src/integrations/ai/providers/openai-provider.js';
import { buildExercisePrompt } from '../src/integrations/ai/prompts/index.js';
import { CONNECTIVES } from '../src/domain/logic/formula.js';
import { sourceTestItems, protectedTestItems } from '../src/persistence/protected-test-items.js';
import { structureOf } from '../src/domain/logic/test-overlap.js';
import { parseFormula } from '../src/domain/logic/formula-parser.js';
import { redactResult, responseFileText } from '../src/analysis/batch-output-redaction.js';

const LEVELS = [2, 3];
const AI_EXERCISE_VERSION = 'ai-rule-validated-v2';
const STORAGE_AUTHORIZATION = 'author-requested-l23-expansion-2026-11-22';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

// --- Arguments -------------------------------------------------------------
const args = process.argv.slice(2);
const write = args.includes('--write');
if (write && args.includes('--plan')) throw new Error('Pass either --plan or --write, not both.');
const allowRemote = args.includes('--allow-remote');
const valueOf = flag => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
const valueIndexes = ['--per-cell', '--run-id'].map(flag => args.indexOf(flag)).filter(i => i !== -1).map(i => i + 1);
const unknown = args.filter((arg, i) => !['--plan', '--write', '--allow-remote', '--per-cell', '--run-id'].includes(arg) &&
  !valueIndexes.includes(i));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const perCell = valueOf('--per-cell') === undefined && !args.includes('--per-cell') ? 5 : Number(valueOf('--per-cell'));
if (!Number.isInteger(perCell) || perCell < 1) throw new Error('--per-cell requires a positive integer.');
const runId = valueOf('--run-id');
// A leading dash is refused so a following flag (e.g. --run-id --write) is never taken as the label.
if (args.includes('--run-id') && (runId === undefined || !/^[A-Za-z0-9_][A-Za-z0-9_-]*$/.test(runId))) {
  throw new Error('--run-id requires a label of letters, digits, dash or underscore only, not starting with a dash.');
}
if (write && !runId) throw new Error('--write requires --run-id LABEL.');

// --- Database guard (prints host and database name only) -------------------
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be configured.');
let target;
try { target = new URL(process.env.DATABASE_URL); } catch { throw new Error('DATABASE_URL is not a valid URL.'); }
const host = target.hostname;
const database = decodeURIComponent(target.pathname.replace(/^\//, ''));
console.log(`Mode: ${write ? 'write' : 'plan'}`);
console.log(`Database host: ${host}`);
console.log(`Database name: ${database}`);
if (!LOCAL_HOSTS.has(host) && !allowRemote) {
  throw new Error(`Refusing to run against non-local host "${host}". Pass --allow-remote to proceed deliberately.`);
}
if (write && !process.env.OPENAI_API_KEY?.trim()) {
  throw new Error('OPENAI_API_KEY is not set. Write mode makes OpenAI calls and cannot run without it.');
}

// --- Output folder (write mode only) ----------------------------------------
const directory = runId ? new URL(`../../docs/ai-exercise-l23-batch/${runId}/`, import.meta.url) : null;
const reportFile = directory ? new URL('report.json', directory) : null;
if (write && existsSync(reportFile)) {
  throw new Error(`docs/ai-exercise-l23-batch/${runId}/report.json already exists; refusing accidental rerun and additional charges.`);
}

const testItems = sourceTestItems();
// Rejection categories reported in the summary; the first four are always shown.
const REASONS = [
  ['exact-test-item', 'exact test item (C1)'],
  ['test-formula', 'identical or equivalent to a test formula (C1)'],
  ['wrong-connective', 'wrong connective'],
  ['wrong-level', 'wrong level'],
  ['catalog-duplicate', 'duplicate of a catalog item'],
  ['answer-mismatch', 'answer disagrees with evaluation'],
  ['unparseable', 'formula could not be parsed'],
  ['assignment-mismatch', 'assignment does not fit the formula'],
  ['invalid-shape', 'malformed candidate'],
  ['formula-length', 'formula too long or empty'],
  ['generation-error', 'generation or API error'],
  ['validation-failed', 'other validation failure'],
];
function describeProtected(items) {
  const count = (where) => items.filter(where).length;
  const fromFiles = count(i => i.source !== 'reserved_test_items' && i.source !== 'test_sets');
  const bySet = ['pretest-v2', 'posttest-v2'].map(id => `${id} ${count(i => i.setId === id && i.source !== 'test_sets' && i.source !== 'reserved_test_items')}`).join(', ');
  const formulas = new Set(items.map(i => structureOf(parseFormula(i.formula)))).size;
  return `Protected test items (decision C1): ${items.length} = ${fromFiles} from source files (${bySet}) + ${items.length - fromFiles} more from the database; ${formulas} distinct formulas. Candidates identical or logically equivalent to any of these formulas are rejected, whatever their truth values.`;
}

const cells = CONNECTIVES.flatMap(connectiveType => LEVELS.map(difficulty => ({ connectiveType, difficulty })));
const cellKey = (c, d) => `${c}|${d}`;

async function catalogCounts(client) {
  const { rows } = await client.query(
    `SELECT target_connective, difficulty_level, count(*)::int AS total,
            count(*) FILTER (WHERE version = $1)::int AS ai
       FROM exercises GROUP BY target_connective, difficulty_level`, [AI_EXERCISE_VERSION]);
  return new Map(rows.map(r => [cellKey(r.target_connective, r.difficulty_level), { total: r.total, ai: r.ai }]));
}

function printTable(title, rows, columns) {
  console.log(`\n${title}`);
  console.table(rows.map(r => Object.fromEntries(columns.map(([label, key]) => [label, r[key]]))));
}

const pool = createPool();
try {
  if (!write) {
    // --- Plan: READ ONLY, no OpenAI calls, no files -------------------------
    const client = await pool.connect();
    let counts, protectedItems;
    try {
      await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      counts = await catalogCounts(client);
      protectedItems = await protectedTestItems(client, testItems);
      await client.query('ROLLBACK');
    } finally { client.release(); }
    const rows = cells.map(({ connectiveType, difficulty }) => {
      const c = counts.get(cellKey(connectiveType, difficulty)) ?? { total: 0, ai: 0 };
      return { connectiveType, difficulty, total: c.total, ai: c.ai, attempts: perCell };
    });
    printTable('Plan (no API calls made, nothing written)', rows,
      [['connective', 'connectiveType'], ['level', 'difficulty'], ['catalog rows', 'total'], ['of which AI', 'ai'], ['attempts', 'attempts']]);
    console.log(`Prompt version: ${buildExercisePrompt({ connectiveType: 'negation', difficulty: 2 }).version}`);
    console.log(`Cells: ${cells.length}; attempts per cell: ${perCell}; maximum OpenAI calls: ${cells.length * perCell} (one per attempt, provider retry suppressed).`);
    console.log(describeProtected(protectedItems));
    console.log(`Rejections will be reported by reason: ${REASONS.slice(0, 4).map(([, label]) => label).join('; ')}; and others.`);
    console.log(`OPENAI_API_KEY: ${process.env.OPENAI_API_KEY?.trim() ? 'set' : 'NOT SET (required for --write)'}`);
    console.log('Write mode requires --run-id LABEL; output goes to docs/ai-exercise-l23-batch/<LABEL>/.');
  } else {
    // --- Write ----------------------------------------------------------------
    mkdirSync(directory, { recursive: true });
    const report = { runId, startedAt: new Date().toISOString(), database: { host, name: database }, perCell,
      storageAuthorization: STORAGE_AUTHORIZATION, calls: 0, results: [] };
    const save = () => writeFileSync(reportFile, JSON.stringify(report, null, 2));
    save();
    for (const { connectiveType, difficulty } of cells) {
      for (let index = 1; index <= perCell; index++) {
        const label = `${connectiveType}-L${difficulty}-${index}`;
        const prompt = buildExercisePrompt({ connectiveType, difficulty });
        writeFileSync(new URL(`${label}.prompt.json`, directory), JSON.stringify(prompt, null, 2));
        let calls = 0, raw = null;
        // Suppress the provider's internal retry: a second fetch throws, so one attempt is one paid call.
        const provider = new OpenAIProvider({ fetchImpl: async (...fetchArgs) => {
          if (++calls > 1) throw new AIGenerationError('invalid-shape-retry-suppressed');
          report.calls++; save();
          const response = await fetch(...fetchArgs);
          if (!response.ok) return response;
          // Kept in memory and written only once classified, so a rejected test item never reaches disk.
          return { ok: true, async json() { raw = await response.text(); return JSON.parse(raw); } };
        } });
        let result;
        try {
          const candidate = await provider.generateExerciseVariant({ connectiveType, difficulty, prompt });
          const stored = await storeExerciseCandidate(pool, { candidate, connectiveType, difficulty,
            promptVersion: prompt.version, storageAuthorization: STORAGE_AUTHORIZATION, testItems });
          result = { label, connectiveType, difficulty, candidate, stored: stored.stored,
            ...(stored.stored ? { exerciseId: stored.exerciseId }
              : { reason: stored.evidence?.reason ?? 'validation-failed', reasonCode: stored.evidence?.code ?? 'validation-failed' }),
            evidence: stored.evidence };
        } catch (error) {
          result = { label, connectiveType, difficulty, stored: false, reason: error.code ?? 'generation-or-storage-failed', reasonCode: 'generation-error' };
        }
        // Decision C1 rejections keep reason and colliding set/position only (batch-output-redaction.js).
        if (raw !== null) writeFileSync(new URL(`${label}.response.json`, directory), responseFileText(result, raw));
        result = redactResult(result);
        report.results.push(result); save();
        console.log(JSON.stringify({ label, stored: result.stored, reason: result.reason ?? 'accepted' }));
      }
    }
    report.completedAt = new Date().toISOString(); save();

    const rows = cells.map(({ connectiveType, difficulty }) => {
      const mine = report.results.filter(r => r.connectiveType === connectiveType && r.difficulty === difficulty);
      return { connectiveType, difficulty, attempts: mine.length, stored: mine.filter(r => r.stored).length };
    });
    printTable('Stored by this batch', rows,
      [['connective', 'connectiveType'], ['level', 'difficulty'], ['attempts', 'attempts'], ['stored', 'stored']]);
    const total = rows.reduce((sum, r) => sum + r.stored, 0);
    const connectivesCovered = CONNECTIVES.filter(c => rows.some(r => r.connectiveType === c && r.stored > 0));
    const { rows: [{ count: aiTotal }] } = await pool.query(
      `SELECT count(*)::int AS count FROM ai_generation_logs l JOIN exercises e ON e.id = l.exercise_id WHERE l.kind = 'exercise'`);
    const rejected = report.results.filter(r => !r.stored);
    const reasonRows = REASONS.map(([code, label], i) => ({ label, count: rejected.filter(r => r.reasonCode === code).length, always: i < 4 }))
      .filter(r => r.always || r.count);
    printTable(`Rejected: ${rejected.length} of ${report.results.length} attempts, by reason`, reasonRows, [['reason', 'label'], ['count', 'count']]);
    report.rejectionsByReason = Object.fromEntries(reasonRows.map(r => [r.label, r.count])); save();
    console.log(`OpenAI calls made: ${report.calls}`);
    console.log(`Stored by this batch: ${total}; connectives with at least one item: ${connectivesCovered.length} of ${CONNECTIVES.length}.`);
    console.log(`AI-generated exercises in the catalog after this run (all batches): ${aiTotal}.`);
    console.log(`Batch target of 30 items across all five connectives: ${total >= 30 && connectivesCovered.length === CONNECTIVES.length ? 'reached' : 'NOT reached'}.`);
  }
} finally { await pool.end(); }
