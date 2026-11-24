import { CTA_CRITERIA, summarizeCTA } from './rubric.js';

// The CTA as ordered multiple choice (author decision 2026-11-25; docs/cta-ordered-choice-v2.json).
// 3 tasks x 4 questions, one per rubric criterion; every question has exactly 4 options, one at
// each rubric level 1-4. The level of the chosen option is the criterion score, so the existing
// rubric code (taskTotal / summarizeCTA) gives the raw total 12-48, CTA% and band unchanged.
// levelRationale, notes and reference are reviewer documentation: stored, never sent to students.

const nonEmpty = v => typeof v === 'string' && v.trim().length > 0;

// Throws with every problem listed; returns the content unchanged when valid.
export function validateOrderedChoice(raw) {
  const problems = [];
  if (!raw || typeof raw !== 'object') throw new TypeError('The instrument must be a JSON object.');
  if (!nonEmpty(raw.id)) problems.push('id is required');
  if (!nonEmpty(raw.rubricVersion)) problems.push('rubricVersion is required');
  if (!Array.isArray(raw.tasks) || raw.tasks.length !== 3) problems.push('exactly 3 tasks are required');
  const ids = new Set();
  const unique = id => { if (!nonEmpty(id)) problems.push('every question and option needs an id'); else if (ids.has(id)) problems.push(`duplicate id ${id}`); else ids.add(id); };
  for (const [t, task] of (raw.tasks ?? []).entries()) {
    if (task.taskType !== t + 1) problems.push(`task ${t + 1}: taskType must be ${t + 1}`);
    if (!nonEmpty(task.title) || !nonEmpty(task.scenario)) problems.push(`task ${t + 1}: title and scenario are required`);
    if (!Array.isArray(task.questions) || task.questions.length !== 4) { problems.push(`task ${t + 1}: exactly 4 questions are required`); continue; }
    const criteria = task.questions.map(q => q.criterion);
    if (CTA_CRITERIA.some(c => criteria.filter(x => x === c).length !== 1)) problems.push(`task ${t + 1}: each criterion (${CTA_CRITERIA.join(', ')}) exactly once`);
    for (const q of task.questions) {
      unique(q.id);
      if (!nonEmpty(q.prompt)) problems.push(`${q.id}: prompt is required`);
      if (!Array.isArray(q.options) || q.options.length !== 4) { problems.push(`${q.id}: exactly 4 options are required`); continue; }
      const levels = q.options.map(o => o.level).sort();
      if (JSON.stringify(levels) !== '[1,2,3,4]') problems.push(`${q.id}: one option at each level 1-4`);
      for (const o of q.options) { unique(o.id); if (!nonEmpty(o.text)) problems.push(`${o.id}: text is required`); }
    }
  }
  if (problems.length) throw new TypeError(`Invalid ordered-choice CTA: ${problems.join('; ')}.`);
  return raw;
}

// Tasks 2 and 3 carry their code inside the scenario after a blank line: intro, code, then any
// closing text. Task 1 has no code.
export function splitScenario(scenario) {
  const parts = scenario.split('\n\n');
  if (parts.length === 1) return { intro: scenario, code: null, outro: null };
  return { intro: parts[0], code: parts[1], outro: parts.slice(2).join('\n\n') || null };
}

// The 12 questions in administration order (task 1 to 3, as listed).
export const questionsInOrder = content => content.tasks.flatMap(task => task.questions.map(q => ({ ...q, taskType: task.taskType })));

// A fresh option order per question for one student (Fisher-Yates; random() in [0, 1)).
export function shuffleOptions(content, random = Math.random) {
  return Object.fromEntries(questionsInOrder(content).map(q => {
    const ids = q.options.map(o => o.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return [q.id, ids];
  }));
}

// What a student sees: no levels, no criteria, no levelRationale, notes or reference.
export function studentView(content, orders) {
  return {
    tasks: content.tasks.map(task => ({ taskType: task.taskType, title: task.title, ...splitScenario(task.scenario) })),
    questions: questionsInOrder(content).map((q, index) => ({ index, id: q.id, taskType: q.taskType, prompt: q.prompt,
      options: orders[q.id].map(id => ({ id, text: q.options.find(o => o.id === id).text })) })),
  };
}

// answers: { questionId: optionId }. Scores by option id (never by displayed position) through
// the existing rubric code. Returns summarizeCTA's result plus the task totals and ratings.
export function scoreAnswers(content, answers) {
  const ratings = content.tasks.map(task => ({ taskType: task.taskType, scores: Object.fromEntries(task.questions.map(q => {
    const option = q.options.find(o => o.id === answers[q.id]);
    if (!option) throw new TypeError(`No valid answer for ${q.id}.`);
    return [q.criterion, option.level];
  })) }));
  const summary = summarizeCTA(ratings);
  return { ...summary, taskTotals: Object.fromEntries(ratings.map(r => [r.taskType, Object.values(r.scores).reduce((a, b) => a + b, 0)])), ratings };
}
