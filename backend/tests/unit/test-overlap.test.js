import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { formulaRelation, testItemOverlap, structureOf } from '../../src/domain/logic/test-overlap.js';
import { sourceTestItems } from '../../src/persistence/protected-test-items.js';
import { EXERCISE_TEMPLATES, TEST_OVERLAP_EXCLUDED } from '../../src/config/exercise-templates.js';
import { TEST_ITEMS_V2 } from '../../src/config/test-items-v2.js';

const items = sourceTestItems();
const v2 = id => TEST_ITEMS_V2.find(t => t.id === id);

test('the source files give 60 test items: the 25-item v2 forms plus the ten new v3 tasks', () => {
  const earlier = sourceTestItems({ includeV3: false });
  assert.equal(earlier.length, 50);
  for (const setId of ['pretest-v2', 'posttest-v2']) {
    const form = items.filter(i => i.setId === setId);
    assert.equal(form.length, 25);
    assert.equal(form.filter(i => i.source === 'docs/published-test-sets.json').length, 10);
    assert.equal(form.filter(i => i.source === 'config/test-items-v2.js').length, 15);
    assert.deepEqual(form.map(i => i.position), Array.from({ length: 25 }, (_, i) => i + 1));
  }
  assert.equal(new Set(earlier.map(i => structureOf(parseFormula(i.formula)))).size, 25);
  // v3 positions 1-10 are the same v1 items (already listed under v2), so only 11-15 are added.
  assert.equal(items.length, 60);
  for (const setId of ['pretest-v3', 'posttest-v3']) {
    const added = items.filter(i => i.setId === setId);
    assert.deepEqual(added.map(i => [i.source, i.position]), [11, 12, 13, 14, 15].map(p => ['config/test-items-v3.js', p]));
  }
});

test('the shared check reproduces decision C1 for templates exactly', () => {
  const overlapping = EXERCISE_TEMPLATES.filter(t => items.some(i => formulaRelation(parseFormula(i.formula), parseFormula(t.formula))))
    .map(t => t.id).sort();
  assert.deepEqual(overlapping, [...TEST_OVERLAP_EXCLUDED].sort());
});

test('an unpublished v2 Level 3 item is an exact test item', () => {
  const spec = v2('and-t1');
  const overlap = testItemOverlap({ formula: spec.formula, variableAssignment: spec.pretest }, items);
  assert.equal(overlap.kind, 'exact-test-item');
  assert.equal(overlap.item.setId, 'pretest-v2');
  assert.equal(overlap.item.source, 'config/test-items-v2.js');
});

test('a renamed and reordered copy of a test formula is rejected, with any truth values', () => {
  // (p↔q)∧r renamed to a, b, c with the conjunction operands swapped.
  for (const variableAssignment of [{ a: true, b: true, c: true }, { a: false, b: true, c: false }]) {
    const overlap = testItemOverlap({ formula: 'c∧(b↔a)', variableAssignment }, items);
    assert.ok(overlap, JSON.stringify(variableAssignment));
    assert.notEqual(overlap.kind, undefined);
  }
  // a=F, b=F, c=T is the pretest task p=F, q=F, r=T itself under the renaming: exact.
  assert.equal(testItemOverlap({ formula: 'c∧(b↔a)', variableAssignment: { a: false, b: false, c: true } }, items).kind, 'exact-test-item');
  // With truth values neither form uses, both are still rejected as test formulas:
  // renamed only, the formula is identical; with the operands swapped as well, equivalent.
  const renamed = testItemOverlap({ formula: '(b↔a)∧c', variableAssignment: { a: true, b: false, c: true } }, items);
  assert.deepEqual([renamed.kind, renamed.relation], ['test-formula', 'identical']);
  const reordered = testItemOverlap({ formula: 'c∧(b↔a)', variableAssignment: { a: true, b: false, c: true } }, items);
  assert.deepEqual([reordered.kind, reordered.relation], ['test-formula', 'equivalent']);
});

test('a logically equivalent formula with a different shape is rejected', () => {
  // (p→q)→r is a v2 item; (¬x∨y)→z has the same truth table under renaming.
  const overlap = testItemOverlap({ formula: '(¬x∨y)→z', variableAssignment: { x: true, y: true, z: true } }, items);
  assert.equal(overlap.kind, 'test-formula');
  assert.equal(overlap.relation, 'equivalent');
});

test('the same formula with different truth values is rejected', () => {
  const spec = v2('iff-t2');   // (p↔q)↔r
  const used = new Set(items.filter(i => i.formula === spec.formula).map(i => JSON.stringify(i.variableAssignment)));
  const other = [true, false].flatMap(p => [true, false].flatMap(q => [true, false].map(r => ({ p, q, r }))))
    .find(a => !used.has(JSON.stringify(a)));
  const overlap = testItemOverlap({ formula: spec.formula, variableAssignment: other }, items);
  assert.equal(overlap.kind, 'test-formula');
  assert.equal(overlap.relation, 'identical');
});

test('an unrelated valid formula passes', () => {
  assert.equal(testItemOverlap({ formula: '(p∨q)∧(p∨r)', variableAssignment: { p: false, q: true, r: true } }, items), null);
  assert.equal(testItemOverlap({ formula: '¬(p∨q∨r)', variableAssignment: { p: false, q: false, r: false } }, items), null);
});
