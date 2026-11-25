import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { assessResponse } from '../../src/domain/diagnostics/assess-response.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';
import { DESCRIPTORS } from '../../src/analysis/rating-rubric.js';
import { parseRatings, scoreRatings } from '../../src/analysis/score-ratings.js';
import { wrongAnswerCases, planRatingSample, buildRatingPacket, answeredSteps, RATED_PROMPT_VERSION, connectiveOf } from '../../src/analysis/rating-sample.js';

// The adviser's rating sample (2026-11-25): 30 AI feedback explanations, three per misconception.
const exercise = (id, formula, variableAssignment, level = 2, version = 'template-v1:x') => ({ id, version, formula, variableAssignment,
  targetConnective: parseFormula(formula).type, difficultyLevel: level });
// One practice bank with cases for every misconception.
const BANK = [
  exercise('e1', '¬p', { p: true }, 1), exercise('e2', '¬p', { p: false }, 1), exercise('e3', '¬(p∨q)', { p: true, q: false }),
  exercise('e4', 'p∧q', { p: true, q: true }), exercise('e5', 'p∧q', { p: true, q: false }), exercise('e6', '(p∨q)∧r', { p: true, q: false, r: true }, 3),
  exercise('e7', 'p∨q', { p: true, q: false }), exercise('e8', 'p∨q', { p: false, q: false }), exercise('e9', '(p∧q)∨r', { p: true, q: false, r: false }, 3),
  exercise('e10', 'p→q', { p: true, q: true }), exercise('e11', 'p→q', { p: true, q: false }), exercise('e12', '(p→q)→p', { p: true, q: true }),
  exercise('e13', 'p↔q', { p: true, q: true }), exercise('e14', 'p↔q', { p: true, q: false }), exercise('e15', '(p↔q)↔p', { p: true, q: true }),
  exercise('e16', '¬p∧¬q', { p: false, q: true }), exercise('e17', '(p∨q)∧p', { p: false, q: false }), exercise('e18', 'p↔(q∨r)', { p: false, q: true, r: false }, 3),
  exercise('e19', '¬(p→q)', { p: false, q: false }), exercise('e20', '(p↔q)∨r', { p: true, q: true, r: false }, 3),
  exercise('e21', '¬q', { q: false }, 1), exercise('e22', '¬(p∧q)', { p: false, q: true }), exercise('e23', 'p∧r', { p: true, r: true }),
  exercise('e24', 'q∧r', { q: true, r: true }), exercise('e25', 'q→r', { q: true, r: false }), exercise('e26', 'r→p', { r: true, p: false }),
  exercise('e27', '¬p→q', { p: false, q: false }), exercise('e28', 'q↔r', { q: true, r: false }), exercise('e29', 'r↔p', { r: false, p: true }),
];
const logged = (logId, identifier, ex, extra = {}) => {
  const c = wrongAnswerCases(ex).find(x => x.violationIdentifier === identifier);
  return { logId, attemptId: `a-${logId}`, violationIdentifier: identifier, outcome: 'generated', promptVersion: RATED_PROMPT_VERSION, model: 'gpt-5-mini',
    explanation: `Logged explanation ${logId}.`, requestedAt: `2026-11-2${logId.length}`, response: c.response, exerciseId: ex.id, exerciseVersion: ex.version,
    formula: ex.formula, variableAssignment: ex.variableAssignment, connective: connectiveOf(identifier), level: ex.difficultyLevel, violation: c.violation, ...extra };
};

test('wrong-answer cases: one wrong step, every other step right, confirmed by the diagnostic engine', () => {
  for (const ex of BANK) for (const c of wrongAnswerCases(ex)) {
    const { diagnostic } = assessResponse(parseFormula(c.formula), c.variableAssignment, c.response);
    assert.equal(diagnostic.violations.length, 1);
    assert.equal(diagnostic.violations[0].violationIdentifier, c.violationIdentifier);
    assert.equal(answeredSteps(c).filter(s => s.wrong).length, 1);
  }
  const ids = new Set(BANK.flatMap(wrongAnswerCases).map(c => c.violationIdentifier));
  assert.deepEqual([...ids].sort(), [...VIOLATION_IDENTIFIERS].sort(), 'the bank covers all ten misconceptions');
});

test('the plan reuses eligible logged explanations (AI-generated, deployed prompt, non-AI exercise, distinct exercises) and fills the rest', () => {
  const existing = [
    logged('1', 'NEG_TRUE_NOT_INVERTED', BANK[0]),
    logged('22', 'NEG_TRUE_NOT_INVERTED', BANK[0]),                                                     // same exercise: not reused twice
    logged('333', 'NEG_TRUE_NOT_INVERTED', BANK[2]),
    logged('4444', 'NEG_FALSE_NOT_INVERTED', exercise('ai', '¬p', { p: false }, 1, 'ai-rule-validated-v2')),   // AI exercise: excluded
    logged('55555', 'AND_ALL_TRUE_REJECTED', BANK[3], { outcome: 'fallback' }),                         // not AI output: excluded
    logged('666666', 'AND_ALL_TRUE_REJECTED', BANK[3], { promptVersion: 'feedback-prompt-v5' }),         // other prompt: excluded
  ];
  const plan = planRatingSample({ existing, practiceExercises: BANK, seed: 's' });
  assert.deepEqual(plan.reused.map(r => r.logId), ['1', '333']);
  assert.equal(plan.shortfall.length, 0);
  const byId = Object.fromEntries(plan.generate.map(g => [g.identifier, g]));
  assert.equal(byId.NEG_TRUE_NOT_INVERTED.need, 1);
  assert.equal(byId.NEG_FALSE_NOT_INVERTED.need, 3);
  assert.ok(byId.NEG_TRUE_NOT_INVERTED.candidates.every(c => !['e1', 'e3'].includes(c.exerciseId)), 'new exercises for the rest');
  assert.equal(plan.generate.reduce((n, g) => n + g.need, 0), 28);
  assert.deepEqual(planRatingSample({ existing, practiceExercises: BANK, seed: 's' }), plan, 'the same seed rebuilds the same plan');
});

const fullSample = () => VIOLATION_IDENTIFIERS.flatMap((identifier, i) => [0, 1, 2].map(k => {
  const ex = BANK.find(e => wrongAnswerCases(e).some(c => c.violationIdentifier === identifier));
  return logged(`${i}${k}`.padEnd(1 + k, 'x'), identifier, ex, { explanation: `Explanation ${identifier} ${k}.` });
}));

test('the packet: 30 printable items with exercise, steps, error and explanation; blank AOQS columns; the sheet scores', () => {
  const packet = buildRatingPacket({ items: fullSample(), seed: 's', generatedAt: '2026-11-25T00:00:00.000Z', model: 'gpt-5-mini', promptVersion: RATED_PROMPT_VERSION });
  assert.equal(packet.ordered.length, 30);
  assert.deepEqual(packet.ordered.map(i => i.itemId), Array.from({ length: 30 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`));
  for (const i of packet.ordered) {
    assert.ok(packet.html.includes(`<h2>${i.itemId}</h2>`) && packet.html.includes(i.explanation) && packet.html.includes(i.violationIdentifier));
  }
  for (const c of ['clarity', 'accuracy', 'relevance']) assert.ok(packet.html.includes(DESCRIPTORS.explanation[c]));
  assert.match(packet.html, /class="wrong"/);
  assert.equal((packet.html.match(/class="box"/g) ?? []).length, 90, 'three blank rating boxes per item');
  const lines = packet.csv.trim().split('\n');
  assert.equal(lines[0], 'rater,item,clarity,accuracy,relevance,variety');
  assert.equal(lines.length, 31);
  assert.ok(lines.slice(1).every(l => /^,E\d\d,,,,NA$/.test(l)));
  assert.ok(Object.values(packet.key.items).every(i => i.kind === 'explanation' && i.source === 'ai'));
  // A completed sheet scores with the existing scorer.
  const filled = [lines[0], ...lines.slice(1).map(l => l.replace(/^,(E\d\d),,,,NA$/, 'R1,$1,5,4,5,NA'))].join('\n');
  const scored = scoreRatings(parseRatings([{ name: 'R1.csv', text: filled }], packet.key), packet.key);
  assert.ok(scored.aoqs.mean > 4.5);
});

test('a packet is refused without 30 items or with a missing explanation', () => {
  const items = fullSample();
  assert.throws(() => buildRatingPacket({ items: items.slice(1), seed: 's', generatedAt: 'x', model: 'm', promptVersion: 'p' }), /30/);
  assert.throws(() => buildRatingPacket({ items: [{ ...items[0], explanation: ' ' }, ...items.slice(1)], seed: 's', generatedAt: 'x', model: 'm', promptVersion: 'p' }), /explanation/);
});
