import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateOrderedChoice, splitScenario, questionsInOrder, shuffleOptions, studentView, scoreAnswers } from '../../src/domain/cta/ordered-choice.js';
import { summarizeCTA, CTA_CRITERIA } from '../../src/domain/cta/rubric.js';

const content = JSON.parse(readFileSync(new URL('../../../docs/cta-ordered-choice-v2.json', import.meta.url), 'utf8'));
const clone = () => JSON.parse(JSON.stringify(content));
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

test('the v2 content passes every rule: 3 tasks x 4 questions, each criterion once, 4 options at levels 1-4', () => {
  assert.equal(validateOrderedChoice(content), content);
  assert.equal(questionsInOrder(content).length, 12);
  for (const task of content.tasks) assert.deepEqual(task.questions.map(q => q.criterion).sort(), [...CTA_CRITERIA].sort());
});

test('validation refuses each broken rule', () => {
  const broken = [
    c => { c.tasks.pop(); },                                          // 2 tasks
    c => { c.tasks[0].questions.pop(); },                             // 3 questions
    c => { c.tasks[1].questions[1].criterion = 'logicalAccuracy'; },  // criterion twice
    c => { c.tasks[2].questions[0].options.pop(); },                  // 3 options
    c => { c.tasks[0].questions[0].options[1].level = 4; },           // level 4 twice, level 3 missing
    c => { c.tasks[0].questions[1].options[0].id = 't1a-4'; },        // duplicate id
    c => { c.tasks[1].taskType = 3; },                                // task order
  ];
  for (const breakIt of broken) { const c = clone(); breakIt(c); assert.throws(() => validateOrderedChoice(c), /Invalid ordered-choice CTA/); }
});

test('scenarios split into intro, code and closing text at blank lines; task 1 has no code', () => {
  const [t1, t2, t3] = content.tasks.map(t => splitScenario(t.scenario));
  assert.equal(t1.code, null);
  assert.equal(t2.intro, 'Consider this code:');
  assert.equal(t2.code, 'if (!isWeekend && (hasPermit || isStaff)) {\n  allowEntry = true;\n}');
  assert.equal(t2.outro, 'The inputs are isWeekend = false, hasPermit = false, isStaff = true.');
  assert.equal(t3.code, 'IF (age >= 18 OR isVerified) THEN denyAccess()');
  assert.equal(t3.outro, null);
});

test('options are shuffled per student (a permutation per question) and the student view hides levels and rationale', () => {
  const a = shuffleOptions(content, seeded(7)), b = shuffleOptions(content, seeded(99));
  for (const q of questionsInOrder(content)) {
    assert.deepEqual([...a[q.id]].sort(), q.options.map(o => o.id).sort());
  }
  assert.notDeepEqual(a, b, 'different students get different orders');
  const view = studentView(content, a);
  assert.deepEqual(view.questions[0].options.map(o => o.id), a['t1-accuracy']);
  const text = JSON.stringify(view);
  for (const hidden of ['level', 'levelRationale', 'criterion', 'notes', 'reference', 'Approves and denies every case correctly.']) assert.equal(text.includes(hidden), false, hidden);
  assert.deepEqual(Object.keys(view.questions[0].options[0]).sort(), ['id', 'text']);
});

test('scoring uses the chosen option id, and totals match summarizeCTA', () => {
  const pick = level => Object.fromEntries(questionsInOrder(content).map(q => [q.id, q.options.find(o => o.level === level).id]));
  assert.equal(scoreAnswers(content, pick(4)).total, 48);
  assert.equal(scoreAnswers(content, pick(1)).total, 12);
  // A mixed answer set: the score is the levels of the chosen ids, whatever order they were shown in.
  const rnd = seeded(5);
  for (let trial = 0; trial < 20; trial++) {
    const answers = Object.fromEntries(questionsInOrder(content).map(q => [q.id, q.options[Math.floor(rnd() * 4)].id]));
    const ratings = content.tasks.map(t => ({ taskType: t.taskType, scores: Object.fromEntries(t.questions.map(q => [q.criterion, q.options.find(o => o.id === answers[q.id]).level])) }));
    const expected = summarizeCTA(ratings), got = scoreAnswers(content, answers);
    assert.deepEqual([got.total, got.percentage, got.classification], [expected.total, expected.percentage, expected.classification]);
    assert.equal(Object.values(got.taskTotals).reduce((x, y) => x + y, 0), got.total);
  }
  assert.throws(() => scoreAnswers(content, { ...pick(4), 't2-reasoning': 't1a-4' }), /No valid answer/);
});
