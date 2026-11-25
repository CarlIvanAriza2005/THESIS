import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../../src/persistence/migrate.js';
import { createRepositories } from '../../src/persistence/repositories.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../../src/domain/logic/truth-evaluator.js';
import { classifyDifficulty } from '../../src/domain/rule-engine/difficulty-classifier.js';
import { createAssessmentService } from '../../src/application/services/assessment.service.js';
import { createAIFeedbackService } from '../../src/application/services/ai-feedback.service.js';
import { MockAIProvider } from '../../src/integrations/ai/providers/mock-provider.js';
import { planRatingSample, requestMissingExplanations, loadLoggedExplanations } from '../../src/analysis/rating-sample.js';

// Missing explanations are requested through the app's own services and logged as usual; the
// next plan reuses them (the OpenAI provider is replaced by the mock here).
let db, pool, repos;
const student = randomUUID();
const FORMULAS = [['¬p', { p: true }], ['¬p', { p: false }], ['p∧q', { p: true, q: true }], ['p∧q', { p: true, q: false }], ['p→q', { p: true, q: false }],
  ['p↔q', { p: true, q: true }], ['p↔q', { p: true, q: false }], ['p∨q', { p: true, q: false }], ['p∨q', { p: false, q: false }], ['p→q', { p: false, q: true }],
  ['¬q', { q: true }], ['¬q', { q: false }], ['q∧r', { q: true, r: true }], ['q∧r', { q: true, r: false }], ['q→r', { q: true, r: false }],
  ['q↔r', { q: false, r: false }], ['q↔r', { q: true, r: false }], ['q∨r', { q: false, r: true }], ['q∨r', { q: false, r: false }], ['q→r', { q: false, r: false }],
  ['¬r', { r: true }], ['¬r', { r: false }], ['p∧r', { p: true, r: true }], ['p∧r', { p: false, r: true }], ['r→p', { r: true, p: false }],
  ['p↔r', { p: false, r: false }], ['p↔r', { p: false, r: true }], ['p∨r', { p: false, r: true }], ['p∨r', { p: false, r: false }], ['r→p', { r: false, p: true }]];

before(async () => {
  db = new PGlite();
  pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); },
    async connect() { return { query: pool.query, release() {} }; } };
  await migrate(pool);
  repos = createRepositories(pool);
  for (const [formula, assignment] of FORMULAS) {
    const ast = parseFormula(formula);
    await pool.query(`INSERT INTO exercises (id, version, formula, variable_assignment, correct_value, target_connective, difficulty_level)
      VALUES ($1, 'template-v1:fixture', $2, $3, $4, $5, $6)`, [randomUUID(), formula, JSON.stringify(assignment), evaluateFormula(ast, assignment).correctValue, ast.type, classifyDifficulty(ast).level]);
  }
  await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [student, 'e2e-test-ai-rating-sample@logic-lab.local', '$2a$12$' + 'x'.repeat(53)]);
});
after(async () => { if (db) await db.close(); });

test('missing explanations are requested through the feedback service, logged, and then reused by the next plan', async () => {
  const plan = planRatingSample({ existing: await loadLoggedExplanations(pool), practiceExercises: await repos.exerciseCatalog.listValidated(), seed: 'it' });
  assert.equal(plan.reused.length, 0);
  assert.equal(plan.shortfall.length, 0);
  assert.equal(plan.generate.reduce((n, g) => n + g.need, 0), 30);
  const assessmentService = createAssessmentService({ exerciseReader: repos.exerciseReader, attempts: repos.attempts });
  const feedbackService = createAIFeedbackService({ assessmentService, provider: new MockAIProvider(), feedbackAudit: repos.feedbackAudit,
    testRepository: repos.testRepository, exerciseReader: repos.exerciseReader, promptVersion: 'v4' });
  const done = await requestMissingExplanations({ plan, assessmentService, feedbackService, studentId: student });
  assert.equal(done.filter(d => d.status === 'generated').length, 30);
  const logs = (await pool.query(`SELECT outcome, prompt_version, provider FROM feedback_request_logs`)).rows;
  assert.equal(logs.length, 30, 'each request logged as usual');
  assert.ok(logs.every(l => l.outcome === 'generated' && l.prompt_version === 'feedback-prompt-v4' && l.provider === 'mock'));
  assert.equal(Number((await pool.query('SELECT count(*) FROM attempts WHERE student_id = $1', [student])).rows[0].count), 30);

  const again = planRatingSample({ existing: await loadLoggedExplanations(pool), practiceExercises: [], seed: 'it' });
  assert.equal(again.reused.length, 30);
  assert.ok(again.generate.every(g => g.need === 0));
  assert.ok(again.reused.every(r => r.violation.evidence.subformula && r.response.finalValue && r.explanation));
});
