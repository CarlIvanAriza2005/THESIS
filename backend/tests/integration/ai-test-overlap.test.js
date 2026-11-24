import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { storeExerciseCandidate } from '../../src/persistence/store-exercise-candidate.js';
import { sourceTestItems, protectedTestItems } from '../../src/persistence/protected-test-items.js';
import { TEST_ITEMS_V2 } from '../../src/config/test-items-v2.js';

let db, pool;
const testItems = sourceTestItems();
const candidate = (formula, variableAssignment) => ({ formula, variableAssignment,
  proposedCorrectValue: evaluateFormula(parseFormula(formula), variableAssignment).correctValue });
const store = (c, connectiveType, difficulty = 3, options = { testItems }) =>
  storeExerciseCandidate(pool, { candidate: c, connectiveType, difficulty, promptVersion: 'exercise-prompt-v3', ...options });
const count = async () => (await pool.query('SELECT count(*)::int AS n FROM exercises')).rows[0].n;

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);   // fresh database: v2 never published, nothing reserved
});
after(async () => { if (db) await db.close(); });

test('the protected set covers all 60 items (v1, v2 and v3) even when nothing is published or reserved', async () => {
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM reserved_test_items')).rows[0].n, 0);
  assert.equal((await protectedTestItems(pool, testItems)).length, 60);
});

test('a candidate equal to an unpublished v2 Level 3 item is rejected as an exact test item', async () => {
  const spec = TEST_ITEMS_V2.find(t => t.id === 'and-t1');   // (p↔q)∧r
  const result = await store(candidate(spec.formula, spec.posttest), 'conjunction');
  assert.equal(result.stored, false);
  assert.equal(result.evidence.code, 'exact-test-item');
  assert.deepEqual(result.evidence.testOverlap, { kind: 'exact-test-item', relation: 'identical', setId: 'posttest-v2',
    position: result.evidence.testOverlap.position, source: 'config/test-items-v2.js' });
  assert.ok(result.evidence.testOverlap.position > 10);
  assert.equal(await count(), 0);
});

test('a renamed and reordered equivalent of a v2 item is rejected', async () => {
  const result = await store(candidate('c∧(b↔a)', { a: true, b: false, c: true }), 'conjunction');
  assert.deepEqual([result.stored, result.evidence.code, result.evidence.testOverlap.relation], [false, 'test-formula', 'equivalent']);
  assert.match(result.evidence.reason, /decision C1/);
});

test('the same test formula with different truth values is rejected', async () => {
  const spec = TEST_ITEMS_V2.find(t => t.id === 'iff-t2');   // (p↔q)↔r
  const used = [spec.pretest, spec.posttest].map(a => JSON.stringify(a));
  const other = [{ p: true, q: true, r: true }, { p: false, q: true, r: true }, { p: true, q: false, r: false }].find(a => !used.includes(JSON.stringify(a)));
  const result = await store(candidate(spec.formula, other), 'biconditional');
  assert.deepEqual([result.stored, result.evidence.code, result.evidence.testOverlap.relation], [false, 'test-formula', 'identical']);
});

test('an unrelated valid formula passes and is stored', async () => {
  const result = await store(candidate('(p∨q)∧(p∨r)', { p: false, q: true, r: true }), 'conjunction');
  assert.equal(result.stored, true, result.evidence?.reason);
  assert.equal(await count(), 1);
});

test('a reserved_test_items row that is not in the source files is protected too', async () => {
  await pool.query('INSERT INTO reserved_test_items VALUES ($1, $2, $3)',
    [JSON.stringify(parseFormula('p∧(q∨r)')), JSON.stringify({ p: true, q: false, r: true }), 'database-only fixture']);
  const result = await store(candidate('(r∨q)∧p', { p: false, q: true, r: false }), 'conjunction');
  assert.deepEqual([result.stored, result.evidence.code, result.evidence.testOverlap.source], [false, 'test-formula', 'reserved_test_items']);
});

test('wrong connective and wrong level are reported with their own codes', async () => {
  const wrongConnective = await store(candidate('(p∨q)∧(q∨r)', { p: true, q: true, r: true }), 'disjunction');
  assert.equal(wrongConnective.evidence.code, 'wrong-connective');
  const wrongLevel = await store(candidate('(p∨q)∧(q∨r)', { p: true, q: true, r: true }), 'conjunction', 2);
  assert.equal(wrongLevel.evidence.code, 'wrong-level');
});

test('a test item that also fails connective, level or answer checks is still reported as the test item', async () => {
  const spec = TEST_ITEMS_V2.find(t => t.id === 'or-t1');   // (p↔q)∨r, a disjunction at Level 3
  const asTest = candidate(spec.formula, spec.pretest);
  const wrongConnective = await store(asTest, 'negation');
  const wrongLevel = await store(asTest, 'disjunction', 2);
  const wrongAnswer = await store({ ...asTest, proposedCorrectValue: !asTest.proposedCorrectValue }, 'disjunction');
  for (const result of [wrongConnective, wrongLevel, wrongAnswer]) {
    assert.deepEqual([result.stored, result.evidence.code], [false, 'exact-test-item']);
  }
  // Same test formula with other values and the wrong connective: still the C1 reason.
  const other = await store(candidate('(b↔a)∨c', { a: true, b: true, c: true }), 'conjunction');
  assert.equal(other.evidence.code, 'test-formula');
});

test('a catalog duplicate that is also a test item is reported as the test item', async () => {
  const spec = TEST_ITEMS_V2.find(t => t.id === 'imp-t1');   // (p→q)→r
  await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
    VALUES (gen_random_uuid(), 'test-item-l3-v1', $1, $2, $3, 'implication', 3)`,
    [spec.formula, JSON.stringify(spec.pretest), evaluateFormula(parseFormula(spec.formula), spec.pretest).correctValue]);
  const result = await store(candidate(spec.formula, spec.pretest), 'implication');
  assert.equal(result.evidence.code, 'exact-test-item');
});
