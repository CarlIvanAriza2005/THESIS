import { readFileSync } from 'node:fs';
import { formatFormula } from '../domain/logic/formula.js';
import { reservationKey } from '../domain/logic/reservation-identity.js';
import { TEST_ITEMS_V2, TEST_ITEM_V2_ORDER, TEST_SET_V2_IDS } from '../config/test-items-v2.js';
import { TEST_ITEMS_V3, TEST_ITEM_V3_ORDER, TEST_SET_V3_IDS } from '../config/test-items-v3.js';

const PUBLISHED_V1 = new URL('../../../docs/published-test-sets.json', import.meta.url);

// The 60 formal test items from the source files, whether or not v2 or v3 is published in the
// database: each 25-item v2 form is the 10 published v1 items (docs/published-test-sets.json,
// the record test-overlap-report.js reads) followed by its 15 Level 3 items
// (config/test-items-v2.js, which publish-test-sets-v2.js reads), plus the ten new tasks of the
// 15-item v3 forms (config/test-items-v3.js, positions 11-15; their positions 1-10 are the same v1
// items). The v2 Level 3 items stay protected after v3 retires v2. The v4 and v5 forms
// (config/test-items-v4.js, test-items-v5.js) reuse v1, v3 and v2 items, so they add no task. includeV3: false gives the
// earlier 50 (publish-test-sets-v3.js compares against it). Labels only; no answers.
export function sourceTestItems({ publishedV1 = JSON.parse(readFileSync(PUBLISHED_V1, 'utf8')), includeV3 = true } = {}) {
  return ['pretest', 'posttest'].flatMap(kind => [
    ...publishedV1[kind].map((item, i) => ({ formula: item.formula, variableAssignment: item.variableAssignment,
      setId: TEST_SET_V2_IDS[kind], position: i + 1, source: 'docs/published-test-sets.json' })),
    ...TEST_ITEM_V2_ORDER[kind].map((id, i) => {
      const spec = TEST_ITEMS_V2.find(t => t.id === id);
      return { formula: spec.formula, variableAssignment: spec[kind], setId: TEST_SET_V2_IDS[kind],
        position: publishedV1[kind].length + i + 1, source: 'config/test-items-v2.js' };
    }),
    ...(includeV3 ? TEST_ITEM_V3_ORDER[kind].map((id, i) => {
      const spec = TEST_ITEMS_V3.find(t => t.id === id);
      return { formula: spec.formula, variableAssignment: spec[kind], setId: TEST_SET_V3_IDS[kind],
        position: publishedV1[kind].length + i + 1, source: 'config/test-items-v3.js' };
    }) : []),
  ]);
}

const identity = item => {
  try { return reservationKey(item.formula, item.variableAssignment); }
  catch { return `unkeyed:${item.formula}|${JSON.stringify(item.variableAssignment)}`; }
};

// The protected set for decision C1: the source items plus every reserved_test_items row
// and every item of every test set in the database that is not already among them
// (same task under the reservation identity). Read inside the caller's transaction.
export async function protectedTestItems(client, sourceItems) {
  const seen = new Set(), items = [];
  const add = item => { const key = identity(item); if (!seen.has(key)) { seen.add(key); items.push(item); } };
  sourceItems.forEach(add);
  for (const row of (await client.query('SELECT formula_key, variable_assignment FROM reserved_test_items')).rows) {
    add({ formula: formatFormula(JSON.parse(row.formula_key)), variableAssignment: row.variable_assignment, source: 'reserved_test_items' });
  }
  for (const set of (await client.query('SELECT id, items FROM test_sets ORDER BY id')).rows) {
    set.items.forEach((item, i) => add({ formula: item.formula, variableAssignment: item.variableAssignment,
      setId: set.id, position: i + 1, source: 'test_sets' }));
  }
  return items;
}
