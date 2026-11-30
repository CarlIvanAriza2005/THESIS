import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { reservationKey } from '../../src/domain/logic/reservation-identity.js';
import { testFormV4 } from '../../src/config/test-items-v4.js';
import { testFormV6, TEST_FORM_V6_ITEMS, TEST_FORM_V6_TRUE, TEST_SET_V6_IDS } from '../../src/config/test-items-v6.js';
import { sourceTestItems } from '../../src/persistence/protected-test-items.js';
import { convertedScore, TEST_SCORE_SCALE } from '../../src/domain/test-score.js';

// pretest-v6 / posttest-v6 (author decision 2026-11-26): 20 items, the v4 forms again.
const v1 = JSON.parse(readFileSync(new URL('../../../docs/published-test-sets.json', import.meta.url), 'utf8'));
const form = kind => testFormV6(kind, v1);
const key = i => reservationKey(i.formula, i.variableAssignment);
const truth = i => evaluateFormula(parseFormula(i.formula), i.variableAssignment).correctValue;

test('20 items per form, identical to v4: ten v1 items, five Level 2, five Level 3; four per operation', () => {
  assert.equal(TEST_FORM_V6_ITEMS, 20);
  assert.deepEqual(TEST_SET_V6_IDS, { pretest: 'pretest-v6', posttest: 'posttest-v6' });
  for (const kind of ['pretest', 'posttest']) {
    const all = form(kind);
    assert.equal(all.length, 20);
    assert.deepEqual(all, testFormV4(kind, v1), `${kind} is the v4 form`);
    assert.deepEqual(all.slice(0, 10).map(i => [i.formula, i.variableAssignment]), v1[kind].map(i => [i.formula, i.variableAssignment]));
    assert.deepEqual(all.map(i => classifyDifficulty(parseFormula(i.formula)).level), [...Array(15).fill(2), ...Array(5).fill(3)], kind);
    for (const c of ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']) {
      assert.equal(all.filter(i => parseFormula(i.formula).type === c).length, 4, `${kind} ${c}`);
    }
  }
});

test('10 of the 20 answers on each form are true; no task twice; no pair on both forms; all in the C1 protected set', () => {
  const protectedKeys = new Set(sourceTestItems().map(key));
  for (const kind of ['pretest', 'posttest']) {
    assert.equal(form(kind).filter(truth).length, TEST_FORM_V6_TRUE, kind);
    assert.equal(new Set(form(kind).map(key)).size, 20, kind);
    for (const i of form(kind)) assert.ok(protectedKeys.has(key(i)), `${kind} ${i.position} ${i.formula}`);
  }
  const pre = new Set(form('pretest').map(key));
  for (const i of form('posttest')) assert.equal(pre.has(key(i)), false, i.formula);
});

test('earlier scores convert to /20 for display only; a 20-item score is not converted', () => {
  assert.equal(TEST_SCORE_SCALE, 20);
  assert.deepEqual(convertedScore(12, 15), { correct: 16, total: 20 });
  assert.deepEqual(convertedScore(15, 15), { correct: 20, total: 20 });
  assert.deepEqual(convertedScore(0, 15), { correct: 0, total: 20 });
  assert.deepEqual(convertedScore(13, 15), { correct: 17.3, total: 20 });
  assert.deepEqual(convertedScore(11, 15), { correct: 14.7, total: 20 });
  assert.deepEqual(convertedScore(7, 10), { correct: 14, total: 20 });
  assert.equal(convertedScore(16, 20), null);
  assert.equal(convertedScore(0, 0), null);
  assert.equal(convertedScore(null, 15), null);
});
