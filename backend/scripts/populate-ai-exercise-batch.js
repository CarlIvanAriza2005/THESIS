// AI exercise variants at Levels 2 and 3 for all five connectives.
//   node --env-file=.env scripts/populate-ai-exercise-batch.js [--plan | --write] [--per-cell N] [--allow-remote]
// --plan (default): no OpenAI calls and no writes. Reads catalog counts inside a
// READ ONLY transaction and prints the attempts and API calls a run would make.
// --write: one OpenAI call per attempt; stores candidates that pass validation.
//
// Companion to populate-exercise-batch.js, whose 2026-09-19 Level 1 run is a
// record and is left untouched. Level 1 allows one connective and one distinct
// variable, so binary connectives cannot reach it except in degenerate forms.
//
// Storage mirrors storeExerciseCandidate (same locks, duplicate checks against
// catalog, manual fixtures and reserved test items, same reservation identity
// rule, same exercises + ai_generation_logs rows). It is reproduced here only
// so the log payload can carry this batch's storageAuthorization; the shared
// module is not modified. Items are rule-validated, not expert-reviewed.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createPool } from '../src/persistence/pool.js';
import { existingExerciseItems } from '../src/persistence/store-exercise-candidate.js';
import { loadReservations, matchesReservation } from '../src/persistence/test-item-reservations.js';
import { OpenAIProvider } from '../src/integrations/ai/providers/openai-provider.js';
import { buildExercisePrompt } from '../src/integrations/ai/prompts/index.js';
import { CONNECTIVES } from '../src/domain/logic/formula.js';
import { validateExerciseCandidate, EXERCISE_VALIDATION_VERSION } from '../src/domain/logic/exercise-candidate-validator.js';

const LEVELS = [2, 3];
const EXERCISE_VERSION = 'ai-rule-validated-v2';
const STORAGE_AUTHORIZATION = 'author-requested-l23-expansion-2026-11-22';
const MODEL = 'gpt-5-mini';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

// --- Arguments -------------------------------------------------------------
const args = process.argv.slice(2);
const write = args.includes('--write');
if (write && args.includes('--plan')) throw new Error('Pass either --plan or --write, not both.');
const allowRemote = args.includes('--allow-remote');
const perCellIndex = args.indexOf('--per-cell');
const perCell = perCellIndex === -1 ? 5 : Number(args[perCellIndex + 1]);
if (!Number.isInteger(perCell) || perCell < 1) throw new Error('--per-cell requires a positive integer.');
const unknown = args.filter((arg, i) => !['--plan', '--write', '--allow-remote', '--per-cell'].includes(arg) &&
  (perCellIndex === -1 || i !== perCellIndex + 1));
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);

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

// --- Output folder ---------------------------------------------------------
const directory = new URL('../../docs/ai-exercise-l23-batch/', import.meta.url);
const reportFile = new URL('report.json', directory);
if (existsSync(reportFile)) {
  throw new Error('docs/ai-exercise-l23-batch/report.json already exists; refusing accidental rerun and additional charges.');
}

const cells = CONNECTIVES.flatMap(connectiveType => LEVELS.map(difficulty => ({ connectiveType, difficulty })));
const cellKey = (c, d) => `${c}|${d}`;

async function catalogCounts(client) {
  const { rows } = await client.query(
    `SELECT target_connective, difficulty_level, count(*)::int AS total,
            count(*) FILTER (WHERE version = $1)::int AS ai
       FROM exercises GROUP BY target_connective, difficulty_level`, [EXERCISE_VERSION]);
  return new Map(rows.map(r => [cellKey(r.target_connective, r.difficulty_level), { total: r.total, ai: r.ai }]));
}

// Same transaction, locks, checks and inserts as storeExerciseCandidate; only the
// storageAuthorization in the log payload differs.
async function storeCandidate(pool, { candidate, connectiveType, difficulty, promptVersion }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE reserved_test_items IN SHARE MODE');
    const checked = validateExerciseCandidate(candidate, connectiveType, { difficulty,
      existingExercises: await existingExerciseItems(client) });
    if (checked.validationStatus !== 'passed') {
      await client.query('ROLLBACK');
      return { stored: false, ...checked };
    }
    if (matchesReservation(await loadReservations(client), checked.exercise)) {
      await client.query('ROLLBACK');
      return { stored: false, validationStatus: 'failed', exercise: null,
        evidence: { ...checked.evidence, reservedTestItem: true, reason: 'Candidate matches a reserved test item under the reservation identity rule.' } };
    }
    const exerciseId = randomUUID();
    const generationId = randomUUID();
    await client.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [exerciseId, EXERCISE_VERSION, checked.exercise.formula, JSON.stringify(checked.exercise.variableAssignment),
      checked.exercise.correctValue, connectiveType, difficulty]);
    await client.query(`INSERT INTO ai_generation_logs
      (id,kind,exercise_id,prompt_version,payload,validation_status,validation_rule_version,validation_evidence)
      VALUES ($1,'exercise',$2,$3,$4,'passed',$5,$6)`,
    [generationId, exerciseId, promptVersion, JSON.stringify({ candidate, model: MODEL,
      reviewStatus: 'rule-validated', expertReviewed: false, storageAuthorization: STORAGE_AUTHORIZATION }),
    EXERCISE_VALIDATION_VERSION, JSON.stringify(checked.evidence)]);
    await client.query('COMMIT');
    return { stored: true, exerciseId, generationId, ...checked };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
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
    let counts;
    try {
      await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      counts = await catalogCounts(client);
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
    console.log(`OPENAI_API_KEY: ${process.env.OPENAI_API_KEY?.trim() ? 'set' : 'NOT SET (required for --write)'}`);
    console.log('Output folder: docs/ai-exercise-l23-batch/ (not created in plan mode).');
  } else {
    // --- Write ----------------------------------------------------------------
    mkdirSync(directory, { recursive: true });
    const report = { startedAt: new Date().toISOString(), database: { host, name: database }, perCell,
      storageAuthorization: STORAGE_AUTHORIZATION, calls: 0, results: [] };
    const save = () => writeFileSync(reportFile, JSON.stringify(report, null, 2));
    save();
    for (const { connectiveType, difficulty } of cells) {
      for (let index = 1; index <= perCell; index++) {
        const label = `${connectiveType}-L${difficulty}-${index}`;
        const prompt = buildExercisePrompt({ connectiveType, difficulty });
        writeFileSync(new URL(`${label}.prompt.json`, directory), JSON.stringify(prompt, null, 2));
        let calls = 0;
        // Suppress the provider's internal retry: a second fetch throws, so one attempt is one paid call.
        const provider = new OpenAIProvider({ fetchImpl: async (...fetchArgs) => {
          if (++calls > 1) throw new Error('Batch allows exactly one API call per attempt.');
          report.calls++; save();
          const response = await fetch(...fetchArgs);
          if (!response.ok) return response;
          return { ok: true, async json() {
            const raw = await response.text();
            writeFileSync(new URL(`${label}.response.json`, directory), raw);
            return JSON.parse(raw);
          } };
        } });
        let result;
        try {
          const candidate = await provider.generateExerciseVariant({ connectiveType, difficulty, prompt });
          const stored = await storeCandidate(pool, { candidate, connectiveType, difficulty, promptVersion: prompt.version });
          result = { label, connectiveType, difficulty, candidate, stored: stored.stored,
            ...(stored.stored ? { exerciseId: stored.exerciseId, generationId: stored.generationId } : { reason: stored.evidence?.reason ?? 'validation-failed' }),
            evidence: stored.evidence };
        } catch (error) {
          result = { label, connectiveType, difficulty, stored: false, reason: error.code ?? 'generation-or-storage-failed' };
        }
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
    console.log(`OpenAI calls made: ${report.calls}`);
    console.log(`Stored by this batch: ${total}; connectives with at least one item: ${connectivesCovered.length} of ${CONNECTIVES.length}.`);
    console.log(`AI-generated exercises in the catalog after this run (all batches): ${aiTotal}.`);
    console.log(`Batch target of 30 items across all five connectives: ${total >= 30 && connectivesCovered.length === CONNECTIVES.length ? 'reached' : 'NOT reached'}.`);
  }
} finally { await pool.end(); }
