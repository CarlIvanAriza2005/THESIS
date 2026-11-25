import { randomUUID } from 'node:crypto';
import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../domain/rule-engine/difficulty-classifier.js';
import { reservationKey } from '../domain/logic/reservation-identity.js';
import { testItemOverlap } from '../domain/logic/test-overlap.js';
import { TEST_ITEMS_V2, TEST_ITEM_V2_VERSION } from '../config/test-items-v2.js';
import { TEST_SET_V3_IDS, TEST_ITEM_V3_VERSION } from '../config/test-items-v3.js';
import { TEST_SET_V4_IDS } from '../config/test-items-v4.js';
import { TEST_ITEM_V5_LEVEL3_ORDER, TEST_SET_V5_IDS, TEST_FORM_V5_ITEMS, TEST_FORM_V5_TRUE } from '../config/test-items-v5.js';
import { protectedTestItems, sourceTestItems } from './protected-test-items.js';

const V1_IDS = Object.freeze({ pretest: 'pretest-v1', posttest: 'posttest-v1' });
const PREFIX_CONNECTIVE = { neg: 'negation', and: 'conjunction', or: 'disjunction', imp: 'implication', iff: 'biconditional' };
const truth = item => evaluateFormula(parseFormula(item.formula), item.variableAssignment).correctValue;

// Publishes pretest-v5 / posttest-v5 (author decision changed on 2026-11-25: 15 items): the ten
// items of each published v1 form, in their order, then five Level 3 items from TEST_ITEMS_V2
// with their v2 assignments. Dry run by default, inside a READ ONLY transaction. With write:
// inserts any missing exercise rows and reservations (on a database that published v2 they
// already exist), creates both v5 sets and retires v4 (and v3 if still active), the same way
// earlier versions were retired. v4 itself is never edited; existing v3/v4 sessions keep
// resuming and keep their results; reservations stay. Never overwrites a set; refuses if v5
// exists. Refuses to retire sets that already have sessions unless allowV4Sessions confirms those
// are not participant data. Refuses unless each form has 15 distinct tasks, 8 true answers, no
// task on both forms, and every item already in the C1 protected set.
export async function publishTestSetsV5(pool, { write = false, allowV4Sessions = false, createId = randomUUID } = {}) {
  const client = await pool.connect();
  try {
    if (write) {
      await client.query('BEGIN');
      await client.query('LOCK TABLE reserved_test_items IN EXCLUSIVE MODE');
      await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
      await client.query('LOCK TABLE test_sets IN EXCLUSIVE MODE');
    } else await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const earlier = [...Object.values(TEST_SET_V3_IDS), ...Object.values(TEST_SET_V4_IDS)];
    const sets = (await client.query('SELECT id, kind, items, retired_at FROM test_sets WHERE id = ANY($1)',
      [[...Object.values(V1_IDS), ...earlier, ...Object.values(TEST_SET_V5_IDS)]])).rows;
    const byId = Object.fromEntries(sets.map(s => [s.id, s]));
    for (const id of Object.values(TEST_SET_V5_IDS)) if (byId[id]) throw new Error(`${id} already exists; refusing to overwrite.`);
    for (const id of Object.values(V1_IDS)) if (!byId[id]) throw new Error(`${id} not found; v5 starts from the published v1 items.`);

    const retire = earlier.filter(id => byId[id] && !byId[id].retired_at);
    const sessions = (await client.query(`SELECT test_set_id, count(*)::int AS started, count(submitted_at)::int AS submitted
      FROM test_sessions WHERE test_set_id = ANY($1) GROUP BY test_set_id ORDER BY test_set_id`, [retire])).rows;
    if (write && sessions.length && !allowV4Sessions) {
      throw new Error(`Sets to retire already have sessions (${sessions.map(s => `${s.test_set_id}: ${s.started}`).join(', ')}). ` +
        'Confirm they are not participant data and rerun with --allow-v4-sessions.');
    }

    const existing = (await client.query('SELECT id, version, formula, variable_assignment, correct_value FROM exercises')).rows;
    const items = { pretest: [...byId[V1_IDS.pretest].items], posttest: [...byId[V1_IDS.posttest].items] };
    for (const kind of ['pretest', 'posttest']) if (items[kind].length !== 10) throw new Error(`${V1_IDS[kind]} has ${items[kind].length} items, expected 10.`);
    const created = [], reservations = [], level3 = [];
    for (const kind of ['pretest', 'posttest']) {
      for (const itemId of TEST_ITEM_V5_LEVEL3_ORDER[kind]) {
        const spec = TEST_ITEMS_V2.find(i => i.id === itemId);
        const ast = parseFormula(spec.formula);
        const connective = PREFIX_CONNECTIVE[itemId.split('-')[0]];
        if (classifyDifficulty(ast).level !== 3 || ast.type !== connective) throw new Error(`${itemId} is not a Level 3 ${connective} item.`);
        const assignment = spec[kind];
        const correct = evaluateFormula(ast, assignment).correctValue;
        const key = reservationKey(ast, assignment);
        let row = existing.find(e => e.formula === spec.formula && reservationKey(e.formula, e.variable_assignment) === key);
        if (row && row.correct_value !== correct) throw new Error(`Existing exercise ${row.id} disagrees with the evaluator.`);
        if (!row) {
          row = { id: createId(), version: TEST_ITEM_V2_VERSION, formula: spec.formula, variable_assignment: assignment, correct_value: correct };
          created.push({ ...row, target_connective: connective, difficulty_level: 3 });
          existing.push(row);
        }
        reservations.push({ formulaKey: JSON.stringify(ast), assignment });
        level3.push({ formula: spec.formula, variableAssignment: assignment, setId: TEST_SET_V5_IDS[kind], itemId });
        items[kind].push({ exerciseId: row.id, version: row.version, formula: row.formula, variableAssignment: assignment });
      }
    }

    // The rules the forms must satisfy; publication refuses otherwise.
    const keyOf = i => reservationKey(i.formula, i.variableAssignment);
    const trueCount = {};
    for (const kind of ['pretest', 'posttest']) {
      if (items[kind].length !== TEST_FORM_V5_ITEMS) throw new Error(`${kind} would have ${items[kind].length} items, expected ${TEST_FORM_V5_ITEMS}.`);
      if (new Set(items[kind].map(keyOf)).size !== TEST_FORM_V5_ITEMS) throw new Error(`${kind} would repeat an item.`);
      trueCount[kind] = items[kind].filter(truth).length;
      if (trueCount[kind] !== TEST_FORM_V5_TRUE) throw new Error(`${kind} would have ${trueCount[kind]} true answers, expected ${TEST_FORM_V5_TRUE}.`);
    }
    const preKeys = new Set(items.pretest.map(keyOf));
    if (items.posttest.some(i => preKeys.has(keyOf(i)))) throw new Error('A formula-and-assignment pair would appear on both forms.');
    const sourceKeys = new Set(sourceTestItems().map(keyOf));
    const uncovered = [...items.pretest, ...items.posttest].filter(i => !sourceKeys.has(keyOf(i)));
    if (uncovered.length) throw new Error(`Not in the C1 protected set: ${uncovered.map(i => i.formula).join(', ')}.`);

    // C1: active practice that the Level 3 items would exclude but the protected set does not (expected: none).
    const before = await protectedTestItems(client, sourceTestItems());
    const practice = (await client.query(`SELECT id, formula, variable_assignment AS "variableAssignment", target_connective AS "targetConnective"
      FROM exercises WHERE retired_at IS NULL AND version <> ALL($1)`, [[TEST_ITEM_V2_VERSION, TEST_ITEM_V3_VERSION]])).rows;
    const newlyExcluded = practice.filter(e => testItemOverlap(e, level3) && !testItemOverlap(e, before))
      .map(e => ({ id: e.id, formula: e.formula, targetConnective: e.targetConnective, collidesWith: testItemOverlap(e, level3).item.itemId }));
    // Reservations already present (a database that published v2 holds all five Level 3 items).
    const reservedKeys = new Set((await client.query('SELECT formula_key, variable_assignment FROM reserved_test_items')).rows
      .map(r => reservationKey(JSON.parse(r.formula_key), r.variable_assignment)));
    const newReservations = reservations.filter(r => !reservedKeys.has(reservationKey(JSON.parse(r.formulaKey), r.assignment))).length;

    if (write) {
      for (const e of created) {
        await client.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`, [e.id, e.version, e.formula, JSON.stringify(e.variable_assignment), e.correct_value,
          e.target_connective, e.difficulty_level]);
      }
      for (const r of reservations) {
        await client.query('INSERT INTO reserved_test_items VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [r.formulaKey, JSON.stringify(r.assignment), 'pretest-v5/posttest-v5 item']);
      }
      for (const kind of ['pretest', 'posttest']) {
        await client.query('INSERT INTO test_sets (id, kind, items) VALUES ($1,$2,$3)', [TEST_SET_V5_IDS[kind], kind, JSON.stringify(items[kind])]);
      }
      if (retire.length) await client.query('UPDATE test_sets SET retired_at = clock_timestamp() WHERE id = ANY($1) AND retired_at IS NULL', [retire]);
      await client.query('COMMIT');
    } else await client.query('ROLLBACK');

    return { mode: write ? 'write' : 'dry-run', sets: TEST_SET_V5_IDS, retires: retire, retiredSessions: sessions, newExercises: created.length,
      newReservations, trueCount, newlyExcluded, practiceChecked: practice.length, pretest: items.pretest, posttest: items.posttest };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}
