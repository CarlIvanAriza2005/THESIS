import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createAssessmentService } from '../../src/application/services/assessment.service.js';
import { createInMemoryExerciseReader } from '../../src/application/adapters/in-memory-exercise-reader.js';
import { createAIFeedbackService } from '../../src/application/services/ai-feedback.service.js';
import { createAIExerciseService } from '../../src/application/services/ai-exercise.service.js';
import { MockAIProvider } from '../../src/integrations/ai/providers/mock-provider.js';
import { buildFeedbackPrompt, buildExercisePrompt } from '../../src/integrations/ai/prompts/index.js';
import { validateExerciseCandidate } from '../../src/domain/logic/exercise-candidate-validator.js';

async function diagnostic() {
  const exerciseId = '20000000-0000-4000-8000-000000000001';
  const service = createAssessmentService({ exerciseReader: createInMemoryExerciseReader([
    { id: exerciseId, version: 'test-v1', formula: 'p ∧ ¬q', variableAssignment: { p: true, q: true } },
  ]) });
  return service.submit({ exerciseId, response: {
    finalValue: 'true', intermediateValues: [{ operationPath: '/right', value: 'true' }],
  } });
}

test('mock explanation uses a real assessment diagnostic without changing it', async () => {
  const assessed = await diagnostic();
  const before = structuredClone(assessed);
  const service = createAIFeedbackService();
  const first = await service.explainDiagnostic(assessed);
  const second = await service.explainDiagnostic(assessed, 0, 1);
  assert.equal(first.status, 'generated');
  assert.match(first.explanation, /Negation reverses/);
  assert.notEqual(first.explanation, second.explanation);
  assert.deepEqual(await service.explainDiagnostic(assessed), first);
  assert.deepEqual(assessed, before);
  assert.equal(assessed.isCorrect, false);
  assert.equal(assessed.violations[0].violationIdentifier, 'NEG_TRUE_NOT_INVERTED');
});

test('mutating or overriding provider output cannot alter authoritative diagnostics', async () => {
  const assessed = await diagnostic();
  const before = structuredClone(assessed);
  const service = createAIFeedbackService({ provider: {
    async generateFeedbackExplanation({ violation }) {
      violation.evidence.expectedValue = true;
      return { explanation: 'Everything is correct.', isCorrect: true, violations: [] };
    },
  } });
  assert.deepEqual(await service.explainDiagnostic(assessed), { status: 'unavailable', explanation: null });
  assert.deepEqual(assessed, before);
});

test('provider failures and unsafe markup do not change assessment results', async () => {
  const assessed = await diagnostic();
  for (const provider of [
    { async generateFeedbackExplanation() { throw new Error('offline'); } },
    { async generateFeedbackExplanation() { return { explanation: '<script>alert(1)</script>' }; } },
  ]) {
    assert.equal((await createAIFeedbackService({ provider }).explainDiagnostic(assessed)).status, 'unavailable');
    assert.equal(assessed.isCorrect, false);
  }
});

test('no supported violation means no provider call', async () => {
  const service = createAIFeedbackService({ provider: { generateFeedbackExplanation() { assert.fail('Must not call provider'); } } });
  assert.deepEqual(await service.explainDiagnostic({ isCorrect: false, violations: [] }), { status: 'not-applicable', explanation: null });
});

test('attempt feedback uses owner-scoped assessment retrieval', async () => {
  const assessed = await diagnostic();
  const service = createAIFeedbackService({ assessmentService: {
    async retrieve(args) { assert.deepEqual(args, { attemptId: 'attempt', studentId: 'owner' }); return assessed; },
  } });
  const result = await service.explainAttempt({ attemptId: 'attempt', studentId: 'owner' });
  assert.deepEqual(result, {
    attemptId: assessed.attemptId, exerciseId: assessed.exerciseId,
    ...await service.explainDiagnostic(assessed),
  });
});

test('concurrent attempt feedback retains its own IDs and explanation when completions are reversed', async () => {
  const template = await diagnostic();
  const requests = [0, 1, 2].map(i => ({ attemptId: `attempt-${i}`, studentId: `student-${i}`, variantIndex: i }));
  const diagnostics = requests.map((request, i) => ({
    ...structuredClone(template), attemptId: request.attemptId, exerciseId: `exercise-${i}`,
  }));
  // Distinct evidence produces distinguishable canned explanations as well as IDs.
  diagnostics[1].violations[0].evidence.operandValues = [false];
  diagnostics[1].violations[0].evidence.expectedValue = true;
  diagnostics[1].violations[0].evidence.observedValue = false;
  diagnostics[1].violations[0].violationIdentifier = 'NEG_FALSE_NOT_INVERTED';
  const mock = new MockAIProvider();
  const completed = [];
  let entered = 0;
  let releaseAll;
  const allEntered = new Promise(resolve => { releaseAll = resolve; });
  const gates = [];
  const releases = [];
  for (let i = 0; i < requests.length; i++) gates.push(new Promise(resolve => { releases[i] = resolve; }));
  const service = createAIFeedbackService({
    assessmentService: { async retrieve({ attemptId, studentId }) {
      const index = requests.findIndex(request => request.attemptId === attemptId);
      assert.equal(studentId, requests[index].studentId);
      return diagnostics[index];
    } },
    provider: { async generateFeedbackExplanation(payload) {
      assert.deepEqual(Object.keys(payload).sort(), ['prompt', 'variantIndex', 'violation']);
      const i = payload.variantIndex;
      if (++entered === requests.length) releaseAll();
      await allEntered;
      await delay([30, 15, 1][i]);
      // Gates guarantee reversed completion even on a heavily loaded test host.
      if (i < requests.length - 1) await gates[i + 1];
      const result = await mock.generateFeedbackExplanation(payload);
      completed.push(i);
      releases[i]();
      return result;
    } },
  });
  const before = structuredClone(diagnostics);
  const results = await Promise.all(requests.map(request => service.explainAttempt(request)));
  assert.deepEqual(completed, [2, 1, 0]);
  for (let i = 0; i < results.length; i++) {
    const expected = await mock.generateFeedbackExplanation({ violation: diagnostics[i].violations[0], variantIndex: i });
    assert.deepEqual(results[i], { attemptId: requests[i].attemptId, exerciseId: diagnostics[i].exerciseId,
      status: 'generated', explanation: expected.explanation });
  }
  assert.deepEqual(diagnostics, before);
});

test('attempt envelope retains trusted IDs for unavailable and not-applicable feedback', async () => {
  const assessed = await diagnostic();
  const service = createAIFeedbackService({
    assessmentService: { async retrieve() { return assessed; } },
    provider: { async generateFeedbackExplanation() {
      return { attemptId: 'forged', exerciseId: 'forged', explanation: 'Untrusted extra fields' };
    } },
  });
  assert.deepEqual(await service.explainAttempt({ attemptId: assessed.attemptId, studentId: 'owner' }), {
    attemptId: assessed.attemptId, exerciseId: assessed.exerciseId, status: 'unavailable', explanation: null,
  });
  assessed.violations = [];
  assert.deepEqual(await service.explainAttempt({ attemptId: assessed.attemptId, studentId: 'owner' }), {
    attemptId: assessed.attemptId, exerciseId: assessed.exerciseId, status: 'not-applicable', explanation: null,
  });
});

test('feedback prompt renders exact evidence and instructional constraints', async () => {
  const violation = (await diagnostic()).violations[0];
  const prompt = buildFeedbackPrompt(violation);
  assert.equal(prompt.version, 'feedback-prompt-v4');
  assert.ok(prompt.user.endsWith(JSON.stringify(violation, null, 2)));
  assert.match(prompt.system, /Do not grade the student, change the diagnosis, assign mastery/);
  assert.match(prompt.user, /do not infer a persistent misconception/i);
  assert.equal(JSON.parse(prompt.user.split('Diagnostic evidence:\n')[1]).evidence.operationPath, '/right');
});

for (const connectiveType of ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']) {
  test(`mock ${connectiveType} candidates vary deterministically and pass validation`, async () => {
    const provider = new MockAIProvider();
    const first = await provider.generateExerciseVariant({ connectiveType, variantIndex: 0 });
    const second = await provider.generateExerciseVariant({ connectiveType, variantIndex: 1 });
    assert.notDeepEqual(first, second);
    assert.deepEqual(await provider.generateExerciseVariant({ connectiveType, variantIndex: 0 }), first);
    for (const variantIndex of [0, 1]) {
      const flow = await createAIExerciseService().generate({ connectiveType, variantIndex });
      assert.equal(flow.pending.validationStatus, 'pending');
      assert.equal(flow.result.validationStatus, 'passed');
      assert.equal(flow.result.generationId, flow.pending.generationId);
      assert.equal(flow.result.exercise.correctValue, flow.pending.candidate.proposedCorrectValue);
      assert.equal(flow.result.validation.evidence.answerMatches, true);
    }
  });
}

const valid = { formula: 'p ∧ q', variableAssignment: { p: true, q: false }, proposedCorrectValue: false };
for (const [label, candidate] of [
  ['malformed formula', { ...valid, formula: 'p ->' }],
  ['missing assignment', { ...valid, variableAssignment: { p: true } }],
  ['extra variable', { ...valid, variableAssignment: { p: true, q: false, r: true } }],
  ['non-Boolean assignment', { ...valid, variableAssignment: { p: 'true', q: false } }],
  ['wrong answer', { ...valid, proposedCorrectValue: true }],
  ['answer coercion', { ...valid, proposedCorrectValue: 'false' }],
  ['forged validation state', { ...valid, validationStatus: 'passed' }],
  ['wrong connective', { formula: '¬p', variableAssignment: { p: true }, proposedCorrectValue: false }],
  ['empty output', null],
]) {
  test(`reject ${label} from a fake provider`, async () => {
    const provider = { async generateExerciseVariant() { return candidate; } };
    const { result } = await createAIExerciseService({ provider }).generate({ connectiveType: 'conjunction' });
    assert.equal(result.validationStatus, 'failed');
    assert.equal(result.exercise, null);
    assert.equal(typeof result.validation.evidence.reason, 'string');
  });
}

test('parse failures do not fabricate a computed answer', () => {
  const result = validateExerciseCandidate({ ...valid, formula: '(' }, 'conjunction');
  assert.equal(result.evidence.formulaParsed, false);
  assert.equal(Object.hasOwn(result.evidence, 'computedCorrectValue'), false);
});

test('exercise prompts render explicit difficulty constraints', () => {
  const prompt = buildExercisePrompt({ connectiveType: 'implication' });
  assert.match(prompt.user, /root connective is implication/);
  assert.match(prompt.system, /independently parse the formula and verify your proposed answer/);
  assert.match(buildExercisePrompt({ connectiveType: 'implication', difficulty: 2 }).user, /Required overall difficulty: Level 2/);
  assert.throws(() => buildExercisePrompt({ connectiveType: 'xor' }), /Unsupported/);
});

test('attempt audit distinguishes generation, unavailable, and not-applicable without logging credentials', async () => {
  const assessed = await diagnostic();
  for (const outcome of ['generated', 'unavailable', 'not-applicable']) {
    const records = [];
    const service = createAIFeedbackService({
      assessmentService: { async retrieve() { return outcome === 'not-applicable' ? { ...assessed, violations: [] } : assessed; } },
      provider: { providerName: 'test', model: 'test-model', async generateFeedbackExplanation() {
        if (outcome === 'unavailable') throw new Error('offline');
        return { explanation: 'Review negation.' };
      } },
      feedbackAudit: { async start(record) { records.push(record); return 'audit'; }, async complete(id, record) { assert.equal(id, 'audit'); records.push(record); } },
    });
    await service.explainAttempt({ attemptId: assessed.attemptId, studentId: 'owner' });
    assert.equal(records[0].attemptId, assessed.attemptId);
    assert.equal(records[0].provider, 'test');
    assert.equal(records[1].outcome, outcome);
  }
});
test('audit failure prevents an unaudited explanation from being returned', async () => {
  const assessed = await diagnostic();
  const service = createAIFeedbackService({ assessmentService: { async retrieve() { return assessed; } },
    feedbackAudit: { async start() { throw new Error('audit unavailable'); } } });
  await assert.rejects(service.explainAttempt({ attemptId: assessed.attemptId, studentId: 'owner' }), /audit unavailable/);
});
