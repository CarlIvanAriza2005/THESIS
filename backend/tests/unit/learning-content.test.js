import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessonCards, LESSON_CARD_PARTS, LESSON_CARDS_VERSION } from '../../src/content/lesson-cards.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { variablesOf } from '../../src/domain/logic/reservation-identity.js';
import { violationOperation } from '../../src/domain/logic/pretest-focus.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';
import * as content from '../../../frontend/src/content/learning-content.js';

const frontendSource = readFileSync(new URL('../../../frontend/src/content/learning-content.js', import.meta.url), 'utf8');
const T = true, F = false;

// Every truth-table row the rule engine gives for a formula, T before F (T T, T F, F T, F F).
function evaluatorRows(formula) {
  const ast = parseFormula(formula), names = variablesOf(ast).sort();
  return Array.from({ length: 2 ** names.length }, (_, mask) => {
    const values = names.map((_, i) => !((mask >> (names.length - 1 - i)) & 1));
    return [...values, evaluateFormula(ast, Object.fromEntries(names.map((n, i) => [n, values[i]]))).correctValue];
  });
}

test('lesson cards v2: five, in course order, each with the four parts in order (rule, truth table, example, common mistake)', () => {
  const cards = lessonCards();
  assert.equal(LESSON_CARDS_VERSION, 'lesson-cards-v2');
  assert.deepEqual([...LESSON_CARD_PARTS], ['rule', 'truthTable', 'example', 'commonMistake']);
  assert.deepEqual(cards.map(c => c.operation), ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
  for (const card of cards) {
    const keys = Object.keys(card);
    assert.deepEqual(LESSON_CARD_PARTS.map(p => keys.indexOf(p)), [...LESSON_CARD_PARTS.map(p => keys.indexOf(p))].sort((x, y) => x - y), `${card.operation}: parts in order`);
    for (const part of ['rule', 'example', 'commonMistake']) assert.ok(typeof card[part] === 'string' && card[part].length > 10, `${card.operation}.${part}`);
    assert.ok(card.truthTable.rows.length >= 2, `${card.operation}.truthTable`);
    assert.match(card.mistakeLabel, /^Common mistakes?$/);
    assert.ok(card.code.length > 10, `${card.operation}: the code example is kept`);
    for (const gone of ['meaning', 'mistake', 'mistakeNote']) assert.equal(card[gone], undefined, `${card.operation}.${gone} replaced`);
  }
});

test('lesson cards v2 use the author\'s text exactly', () => {
  const byOp = Object.fromEntries(lessonCards().map(c => [c.operation, c]));
  assert.equal(byOp.negation.rule, '¬p is TRUE when p is false, and FALSE when p is true. It flips the value.');
  assert.equal(byOp.negation.example, 'p = "The light is on." ¬p = "The light is not on."');
  assert.equal(byOp.negation.commonMistake, 'in ¬(p ∧ q), the ¬ applies to the whole bracket, not just to p. Work out the bracket first, then flip the result.');
  assert.equal(byOp.conjunction.rule, 'p ∧ q is TRUE only when both sides are true.');
  assert.equal(byOp.conjunction.example, '"I have my ID and my ticket." You get in only if you have both.');
  assert.equal(byOp.conjunction.commonMistake, 'thinking one true side is enough. That is OR, not AND.');
  assert.equal(byOp.disjunction.rule, 'p ∨ q is FALSE only when both sides are false. In every other case it is TRUE.');
  assert.equal(byOp.disjunction.example, '"I will pay with cash or card." You can pay if you have either one, or both.');
  assert.equal(byOp.disjunction.commonMistake, 'thinking p ∨ q is false when both sides are true. In logic, OR includes the case where both are true.');
  assert.equal(byOp.implication.rule, 'p → q is FALSE only when p is true and q is false. In every other case it is TRUE.');
  assert.equal(byOp.implication.example, '"If it rains, then the ground is wet." The rule is broken only if it rains and the ground stays dry. If it does not rain, the rule is not broken, whatever the ground is like.');
  assert.equal(byOp.implication.mistakeLabel, 'Common mistakes');
  assert.equal(byOp.implication.commonMistake, 'thinking a false p makes the whole statement false (it does not; it makes it true), and reading p → q as if it were q → p.');
  assert.equal(byOp.biconditional.rule, 'p ↔ q is TRUE only when both sides have the same truth value (both true or both false).');
  assert.equal(byOp.biconditional.example, '"You pass if and only if you score 75 or higher." Passing and scoring 75+ always go together: both happen, or neither does.');
  assert.equal(byOp.biconditional.commonMistake, 'thinking F ↔ F is false. Two false sides match, so p ↔ q is TRUE.');
});

test('the five truth tables match the truth evaluator (rows generated here from evaluateFormula)', () => {
  const headers = { negation: ['p', '¬p'], conjunction: ['p', 'q', 'p ∧ q'], disjunction: ['p', 'q', 'p ∨ q'], implication: ['p', 'q', 'p → q'], biconditional: ['p', 'q', 'p ↔ q'] };
  for (const card of lessonCards()) {
    assert.deepEqual(card.truthTable.columns, headers[card.operation], card.operation);
    assert.equal(parseFormula(card.truthTable.columns.at(-1)).type, card.operation, 'the result column is the card\'s operation');
    assert.deepEqual(card.truthTable.rows, evaluatorRows(card.formula), card.operation);
  }
});

test('lesson-card text (which states rules) is not in the public frontend module', () => {
  for (const card of lessonCards()) for (const field of ['rule', 'example', 'commonMistake']) {
    assert.ok(!frontendSource.includes(card[field]), `${card.operation}.${field} leaked into learning-content.js`);
  }
});

test('text shown before or during tests states no truth rules', () => {
  const rulePhrases = /only when|is true when|is false when|true if|false if|at least one|same value|opposite|flips|both true|both false|or both|whenever|otherwise/i;
  const safe = { GUIDE: content.GUIDE, SYMBOL_SHEET: content.SYMBOL_SHEET, HOME_ABOUT: content.HOME_ABOUT, STEP_NOTES: content.STEP_NOTES,
    OPERATIONS: content.OPERATIONS, PRACTICE_LOCKED: content.PRACTICE_LOCKED, LANDING: content.LANDING };
  for (const [name, value] of Object.entries(safe)) assert.doesNotMatch(JSON.stringify(value), rulePhrases, name);
  // The worked example names the order of steps only: no T/F values.
  const worked = content.GUIDE.sections.find(s => s.id === 'worked-order');
  assert.doesNotMatch(JSON.stringify(worked), /\b(true|false|T|F)\b/);
});

test('every code the backend sends has wording, and every word list is complete', () => {
  const dashboardSource = readFileSync(new URL('../../src/application/services/dashboard.service.js', import.meta.url), 'utf8');
  const actions = [...new Set([...dashboardSource.matchAll(/action: '([a-z-]+)'/g)].map(m => m[1]))];
  assert.equal(actions.length, 7);   // take-cta removed 2026-12-05
  assert.equal(content.NEXT_ACTIONS['take-cta'], undefined);
  for (const action of actions) assert.ok(content.NEXT_ACTIONS[action], action);
  assert.doesNotMatch(dashboardSource, /label:/, 'the dashboard sends codes, not wording');
  assert.deepEqual(Object.keys(content.MISTAKES).sort(), [...VIOLATION_IDENTIFIERS].sort());
  assert.deepEqual(Object.keys(content.OPERATIONS), [...content.OPERATION_ORDER]);
  assert.deepEqual(content.LEVELS, { 1: 'Warm-up', 2: 'Standard', 3: 'Challenge' });
  assert.equal(content.levelLabel(null), 'No level yet');
  assert.equal(content.DASHBOARD.needsAttention({ kind: 'practice', connective: 'implication' }), 'Keep practicing If … then (→)');
});

test('the English sentence bank: 20+ distinct simple present-tense statements', () => {
  const sentences = content.ENGLISH.sentences;
  assert.ok(sentences.length >= 20);
  assert.equal(new Set(sentences.map(s => s.id)).size, sentences.length);
  assert.equal(new Set(sentences.map(s => s.text)).size, sentences.length);
  for (const { text, kind } of sentences) {
    assert.match(text, /^[A-Z].*\.$/, text);
    assert.doesNotMatch(text, /[?!]|\b(will|was|were|did)\b/, text);
    assert.ok(['everyday', 'computing'].includes(kind));
  }
  assert.ok(sentences.some(s => s.kind === 'everyday') && sentences.some(s => s.kind === 'computing'));
  assert.equal(content.ENGLISH.wording.disjunction, '… or …, or both');
});

test('the guided demo: correct values from the rule engine, no test-item overlap, rules kept off the public bundle', async () => {
  const { practiceDemo, PRACTICE_DEMO } = await import('../../src/content/practice-demo.js');
  const { exerciseView } = await import('../../src/api/routes/exercise.routes.js');
  const { testItemOverlap } = await import('../../src/domain/logic/test-overlap.js');
  const { sourceTestItems } = await import('../../src/persistence/protected-test-items.js');
  const demo = practiceDemo(exerciseView);
  assert.equal(demo.recorded, false);
  assert.equal(demo.exercise.exerciseId, 'demo');
  assert.deepEqual(demo.answers, { '/left': false, final: false });   // p → q with p=T, q=F; then false ∧ r
  assert.deepEqual(Object.keys(demo.explanations), ['/left', 'final']);
  assert.equal(testItemOverlap({ formula: PRACTICE_DEMO.formula, variableAssignment: PRACTICE_DEMO.variableAssignment }, sourceTestItems()), null);
  for (const text of Object.values(demo.explanations)) assert.ok(!frontendSource.includes(text));
});
