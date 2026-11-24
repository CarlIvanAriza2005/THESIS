import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessonCards } from '../../src/content/lesson-cards.js';
import { violationOperation } from '../../src/domain/logic/pretest-focus.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';
import * as content from '../../../frontend/src/content/learning-content.js';

const frontendSource = readFileSync(new URL('../../../frontend/src/content/learning-content.js', import.meta.url), 'utf8');
const T = true, F = false;

test('lesson cards: five, in course order, with textbook truth tables and their own operation\'s mistake', () => {
  const cards = lessonCards();
  assert.deepEqual(cards.map(c => c.operation), ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
  const expected = {   // written out independently of the rule engine
    negation: [[T, F], [F, T]],
    conjunction: [[T, T, T], [T, F, F], [F, T, F], [F, F, F]],
    disjunction: [[T, T, T], [T, F, T], [F, T, T], [F, F, F]],
    implication: [[T, T, T], [T, F, F], [F, T, T], [F, F, T]],
    biconditional: [[T, T, T], [T, F, F], [F, T, F], [F, F, T]],
  };
  for (const card of cards) {
    assert.deepEqual(card.truthTable.rows, expected[card.operation], card.operation);
    assert.equal(violationOperation(card.mistake), card.operation, card.mistake);
    for (const field of ['meaning', 'example', 'code', 'mistakeNote']) assert.ok(card[field]?.length > 10, `${card.operation}.${field}`);
  }
  assert.match(cards[1].code, /isLoggedIn && isVerified/);
});

test('lesson-card text (which states rules) is not in the public frontend module', () => {
  for (const card of lessonCards()) for (const field of ['meaning', 'example', 'mistakeNote']) {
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
  assert.equal(actions.length, 7);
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
