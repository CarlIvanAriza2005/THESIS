import { randomUUID } from 'node:crypto';
import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../domain/rule-engine/difficulty-classifier.js';
import { reservationKey } from '../domain/logic/reservation-identity.js';
import { testItemOverlap } from '../domain/logic/test-overlap.js';
import { TEST_ITEMS_V3, TEST_ITEM_V3_ORDER, TEST_ITEM_V3_VERSION, TEST_SET_V3_IDS } from '../config/test-items-v3.js';
import { TEST_SET_V2_IDS } from '../config/test-items-v2.js';
import { protectedTestItems, sourceTestItems } from './protected-test-items.js';

const V1_IDS = Object.freeze({ pretest: 'pretest-v1', posttest: 'posttest-v1' });
const PREFIX_CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };
const FORM_ITEMS = 15;

// Publishes pretest-v3 / posttest-v3: the ten v1 items of each form, in their v1 order, then
// the five TEST_ITEMS_V3 Level 2 items. Dry run by default, inside a READ ONLY transaction.
// With write: inserts the new exercise rows and their reservations, creates both v3 sets and
// retires both v2 sets so the catalog shows only v3. Existing v2 sessions keep resuming and keep
// their results; the v2 reservations stay. Never overwrites a set; refuses if v3 exists.
// Refuses to retire v2 sets that already have sessions unless allowV2Sessions confirms those
// are not participant data. Also reports any active practice exercise the new items would
// newly exclude under decision C1 (expected: none).
export async function publishTestSetsV3(pool, { write = false, allowV2Sessions = false, createId = randomUUID } = {}) {
  const client = await pool.connect();
  try {
    if (write) {
      await client.query('BEGIN');
      await client.query('LOCK TABLE reserved_test_items IN EXCLUSIVE MODE');
      await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
      await client.query('LOCK TABLE test_sets IN EXCLUSIVE MODE');
    } else await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const sets = (await client.query('SELECT id, kind, items, retired_at FROM test_sets WHERE id = ANY($1)',
      [[...Object.values(V1_IDS), ...Object.values(TEST_SET_V2_IDS), ...Object.values(TEST_SET_V3_IDS)]])).rows;
    const byId = Object.fromEntries(sets.map(s => [s.id, s]));
    for (const id of Object.values(TEST_SET_V3_IDS)) if (byId[id]) throw new Error(`${id} already exists; refusing to overwrite.`);
    for (const id of Object.values(V1_IDS)) if (!byId[id]) throw new Error(`${id} not found; v3 starts from the published v1 items.`);

    const retire = Object.values(TEST_SET_V2_IDS).filter(id => byId[id] && !byId[id].retired_at);
    const sessions = (await client.query(`SELECT test_set_id, count(*)::int AS started, count(submitted_at)::int AS submitted
      FROM test_sessions WHERE test_set_id = ANY($1) GROUP BY test_set_id`, [Object.values(TEST_SET_V2_IDS)])).rows;
    if (write && sessions.length && !allowV2Sessions) {
      throw new Error(`v2 sets already have sessions (${sessions.map(s => `${s.test_set_id}: ${s.started}`).join(', ')}). ` +
        'Confirm they are not participant data and rerun with --allow-v2-sessions.');
    }

    const existing = (await client.query('SELECT id, version, formula, variable_assignment, correct_value FROM exercises')).rows;
    const items = { pretest: [...byId[V1_IDS.pretest].items], posttest: [...byId[V1_IDS.posttest].items] };
    const created = [], reservations = [], newItems = [];
    for (const kind of ['pretest', 'posttest']) {
      for (const itemId of TEST_ITEM_V3_ORDER[kind]) {
        const spec = TEST_ITEMS_V3.find(i => i.id === itemId);
        const ast = parseFormula(spec.formula);
        const connective = PREFIX_CONNECTIVE[itemId.split('-')[0]];
        if (classifyDifficulty(ast).level !== 2 || ast.type !== connective) throw new Error(`${itemId} is not a Level 2 ${connective} item.`);
        const assignment = spec[kind];
        const correct = evaluateFormula(ast, assignment).correctValue;
        const key = reservationKey(ast, assignment);
        let row = existing.find(e => e.formula === spec.formula && reservationKey(e.formula, e.variable_assignment) === key);
        if (row && row.correct_value !== correct) throw new Error(`Existing exercise ${row.id} disagrees with the evaluator.`);
        if (!row) {
          row = { id: createId(), version: TEST_ITEM_V3_VERSION, formula: spec.formula, variable_assignment: assignment, correct_value: correct };
          created.push({ ...row, target_connective: connective, difficulty_level: 2 });
          existing.push(row);
        }
        reservations.push({ formulaKey: JSON.stringify(ast), assignment });
        newItems.push({ formula: spec.formula, variableAssignment: assignment, setId: TEST_SET_V3_IDS[kind], itemId });
        items[kind].push({ exerciseId: row.id, version: row.version, formula: row.formula, variableAssignment: assignment });
      }
    }
    for (const kind of ['pretest', 'posttest']) {
      if (items[kind].length !== FORM_ITEMS) throw new Error(`${kind} would have ${items[kind].length} items, expected ${FORM_ITEMS}.`);
      if (new Set(items[kind].map(i => reservationKey(i.formula, i.variableAssignment))).size !== FORM_ITEMS) throw new Error(`${kind} would repeat an item.`);
    }
    const preKeys = new Set(items.pretest.map(i => reservationKey(i.formula, i.variableAssignment)));
    if (items.posttest.some(i => preKeys.has(reservationKey(i.formula, i.variableAssignment)))) {
      throw new Error('A formula-and-assignment pair would appear on both forms.');
    }

    // C1: active practice that the new items would exclude but the existing protected set does not.
    const before = await protectedTestItems(client, sourceTestItems({ includeV3: false }));
    const practice = (await client.query(`SELECT id, formula, variable_assignment AS "variableAssignment", target_connective AS "targetConnective"
      FROM exercises WHERE retired_at IS NULL AND version <> ALL($1)`, [[TEST_ITEM_V3_VERSION]])).rows;
    const newlyExcluded = practice.filter(e => testItemOverlap(e, newItems) && !testItemOverlap(e, before))
      .map(e => ({ id: e.id, formula: e.formula, targetConnective: e.targetConnective, collidesWith: testItemOverlap(e, newItems).item.itemId }));

    if (write) {
      for (const e of created) {
        await client.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`, [e.id, e.version, e.formula, JSON.stringify(e.variable_assignment), e.correct_value,
          e.target_connective, e.difficulty_level]);
      }
      for (const r of reservations) {
        await client.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [r.formulaKey, JSON.stringify(r.assignment), 'pretest-v3/posttest-v3 item']);
      }
      for (const kind of ['pretest', 'posttest']) {
        await client.query('INSERT INTO test_sets (id, kind, items) VALUES ($1,$2,$3)', [TEST_SET_V3_IDS[kind], kind, JSON.stringify(items[kind])]);
      }
      if (retire.length) await client.query('UPDATE test_sets SET retired_at = clock_timestamp() WHERE id = ANY($1) AND retired_at IS NULL', [retire]);
      await client.query('COMMIT');
    } else await client.query('ROLLBACK');

    return { mode: write ? 'write' : 'dry-run', sets: TEST_SET_V3_IDS, retires: retire, v2Sessions: sessions, newExercises: created.length,
      reservations: reservations.length, newlyExcluded, practiceChecked: practice.length, pretest: items.pretest, posttest: items.posttest };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
