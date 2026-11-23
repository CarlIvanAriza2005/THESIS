import { randomUUID } from 'node:crypto';
import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../domain/rule-engine/difficulty-classifier.js';
import { reservationKey } from '../domain/logic/reservation-identity.js';
import { TEST_ITEMS_V2, TEST_ITEM_V2_ORDER, TEST_ITEM_V2_VERSION, TEST_SET_V2_IDS } from '../config/test-items-v2.js';

const V1_IDS = Object.freeze({ pretest: 'pretest-v1', posttest: 'posttest-v1' });
const PREFIX_CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };

// Publishes pretest-v2 / posttest-v2: the ten v1 items of each form, in their v1
// order, followed by the fifteen TEST_ITEMS_V2 items. Dry run by default, inside a
// READ ONLY transaction. With write: inserts the new exercise rows and their
// reservations, creates both v2 sets, and retires both v1 sets so the catalog shows
// only v2. Existing v1 sessions keep resuming and keep their results. Never
// overwrites a set; refuses if v2 already exists. Refuses to retire v1 sets that
// already have sessions unless allowV1Sessions confirms those are not participants.
export async function publishTestSetsV2(pool, { write = false, allowV1Sessions = false, createId = randomUUID } = {}) {
  const client = await pool.connect();
  try {
    if (write) {
      await client.query('BEGIN');
      await client.query('LOCK TABLE reserved_test_items IN EXCLUSIVE MODE');
      await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
      await client.query('LOCK TABLE test_sets IN EXCLUSIVE MODE');
    } else await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const sets = (await client.query('SELECT id, kind, items, retired_at FROM test_sets WHERE id = ANY($1)',
      [[...Object.values(V1_IDS), ...Object.values(TEST_SET_V2_IDS)]])).rows;
    const byId = Object.fromEntries(sets.map(s => [s.id, s]));
    for (const id of Object.values(TEST_SET_V2_IDS)) if (byId[id]) throw new Error(`${id} already exists; refusing to overwrite.`);
    for (const id of Object.values(V1_IDS)) if (!byId[id]) throw new Error(`${id} not found; v2 extends the published v1 sets.`);

    const sessions = (await client.query(`SELECT test_set_id, count(*)::int AS started, count(submitted_at)::int AS submitted
      FROM test_sessions WHERE test_set_id = ANY($1) GROUP BY test_set_id`, [Object.values(V1_IDS)])).rows;
    if (write && sessions.length && !allowV1Sessions) {
      throw new Error(`v1 sets already have sessions (${sessions.map(s => `${s.test_set_id}: ${s.started}`).join(', ')}). ` +
        'Confirm they are not participant data and rerun with --allow-v1-sessions.');
    }

    const existing = (await client.query('SELECT id, version, formula, variable_assignment, correct_value FROM exercises')).rows;
    const items = { pretest: [...byId[V1_IDS.pretest].items], posttest: [...byId[V1_IDS.posttest].items] };
    const created = [], reservations = [];
    for (const kind of ['pretest', 'posttest']) {
      for (const itemId of TEST_ITEM_V2_ORDER[kind]) {
        const spec = TEST_ITEMS_V2.find(i => i.id === itemId);
        const ast = parseFormula(spec.formula);
        const { level } = classifyDifficulty(ast);
        const connective = PREFIX_CONNECTIVE[itemId.split('-')[0]];
        if (level !== 3 || ast.type !== connective) throw new Error(`${itemId} is not a Level 3 ${connective} item.`);
        const assignment = spec[kind];
        const correct = evaluateFormula(ast, assignment).correctValue;
        const key = reservationKey(ast, assignment);
        let row = existing.find(e => reservationKey(e.formula, e.variable_assignment) === key && e.formula === spec.formula);
        if (row && row.correct_value !== correct) throw new Error(`Existing exercise ${row.id} disagrees with the evaluator.`);
        if (!row) {
          row = { id: createId(), version: TEST_ITEM_V2_VERSION, formula: spec.formula, variable_assignment: assignment, correct_value: correct };
          created.push({ ...row, target_connective: connective, difficulty_level: 3 });
          existing.push(row);
        }
        reservations.push({ formulaKey: JSON.stringify(ast), assignment });
        items[kind].push({ exerciseId: row.id, version: row.version, formula: row.formula, variableAssignment: assignment });
      }
    }
    for (const kind of ['pretest', 'posttest']) {
      if (items[kind].length !== 25) throw new Error(`${kind} would have ${items[kind].length} items, expected 25.`);
      const keys = new Set(items[kind].map(i => reservationKey(i.formula, i.variableAssignment)));
      if (keys.size !== 25) throw new Error(`${kind} would repeat an item.`);
    }
    const preKeys = new Set(items.pretest.map(i => reservationKey(i.formula, i.variableAssignment)));
    if (items.posttest.some(i => preKeys.has(reservationKey(i.formula, i.variableAssignment)))) {
      throw new Error('A formula-and-assignment pair would appear on both forms.');
    }

    if (write) {
      for (const e of created) {
        await client.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`, [e.id, e.version, e.formula, JSON.stringify(e.variable_assignment), e.correct_value,
          e.target_connective, e.difficulty_level]);
      }
      for (const r of reservations) {
        await client.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [r.formulaKey, JSON.stringify(r.assignment), 'Approved pretest-v2/posttest-v2 item']);
      }
      for (const kind of ['pretest', 'posttest']) {
        await client.query('INSERT INTO test_sets (id, kind, items) VALUES ($1,$2,$3)', [TEST_SET_V2_IDS[kind], kind, JSON.stringify(items[kind])]);
      }
      await client.query('UPDATE test_sets SET retired_at = clock_timestamp() WHERE id = ANY($1) AND retired_at IS NULL', [Object.values(V1_IDS)]);
      await client.query('COMMIT');
    } else await client.query('ROLLBACK');

    return { mode: write ? 'write' : 'dry-run', sets: TEST_SET_V2_IDS, retires: Object.values(V1_IDS), v1Sessions: sessions,
      newExercises: created.length, reservations: reservations.length, pretest: items.pretest, posttest: items.posttest };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
