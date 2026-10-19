import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenAIProvider } from '../../src/integrations/ai/providers/openai-provider.js';
import { buildFeedbackPrompt, buildExercisePrompt } from '../../src/integrations/ai/prompts/index.js';
import { createAIFeedbackService } from '../../src/application/services/ai-feedback.service.js';
import { createAIExerciseService } from '../../src/application/services/ai-exercise.service.js';
import { countFeedbackWords } from '../../src/integrations/ai/feedback-word-count.js';

const violation = { violationIdentifier: 'NEG_TRUE_NOT_INVERTED', evidence: {
  operandValues: [true], observedValue: true, expectedValue: false,
} };
const prompt = buildFeedbackPrompt(violation);
test('word counting handles whitespace, empty text, and standalone symbols consistently', () => {
  assert.equal(countFeedbackWords(' \n\t '), 0);
  assert.equal(countFeedbackWords(' You\tmarked\nq\u00a0= true. '), 5);
  assert.equal(countFeedbackWords('Re-evaluate q.'), 2);
});

test('36 words retry once and exactly 35 words are accepted unchanged', async t => {
  key(t);
  let calls = 0;
  const accepted = ' word'.repeat(35) + '\n';
  const provider = new OpenAIProvider({ fetchImpl: async () => {
    return response(JSON.stringify({ explanation: ++calls === 1 ? 'word '.repeat(36) : accepted }));
  } });
  assert.deepEqual(await provider.generateFeedbackExplanation({ violation }), { explanation: accepted });
  assert.equal(calls, 2);
});

test('two overlong responses return reviewed feedback without a third request', async t => {
  key(t);
  let calls = 0;
  const provider = new OpenAIProvider({ fetchImpl: async () => {
    calls++;
    return response(JSON.stringify({ explanation: 'word '.repeat(36) }));
  } });
  const service = createAIFeedbackService({ provider, reviewedFeedback: { NEG_TRUE_NOT_INVERTED: 'Reviewed fixture.' } });
  assert.deepEqual(await service.explainDiagnostic({ violations: [violation] }), { status: 'reviewed', explanation: 'Reviewed fixture.' });
  assert.equal(calls, 2);
});

test('overlong feedback retry shares the deadline and falls back on timeout', async t => {
  key(t);
  let calls = 0;
  let signal;
  const provider = new OpenAIProvider({ timeoutMs: 40, fetchImpl: async (_, options) => {
    signal = options.signal;
    if (++calls === 1) return response(JSON.stringify({ explanation: 'word '.repeat(36) }));
    return new Promise(() => {});
  } });
  const service = createAIFeedbackService({ provider, reviewedFeedback: { NEG_TRUE_NOT_INVERTED: 'Reviewed fixture.' } });
  assert.equal((await service.explainDiagnostic({ violations: [violation] })).status, 'reviewed');
  assert.equal(calls, 2);
  assert.equal(signal.aborted, true);
});
const response = content => ({ ok: true, async json() {
  return { choices: [{ finish_reason: 'stop', message: { content } }] };
} });
function key(t, value = 'test-placeholder') {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = value;
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
}

test('OpenAI sends exact templates and model and returns parsed feedback', async t => {
  key(t);
  const provider = new OpenAIProvider({ fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-placeholder');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'gpt-5-mini');
    assert.deepEqual(body.messages, [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }]);
    assert.deepEqual(body.response_format, { type: 'json_object' });
    return response('{"explanation":"Negation changes true to false."}');
  } });
  assert.deepEqual(await provider.generateFeedbackExplanation({ violation, prompt }), { explanation: 'Negation changes true to false.' });
});

test('invalid JSON retries once with identical request and then succeeds', async t => {
  key(t);
  const bodies = [];
  const provider = new OpenAIProvider({ fetchImpl: async (_, options) => {
    bodies.push(options.body);
    return response(bodies.length === 1 ? 'not JSON' : '{"explanation":"Try reversing true to false."}');
  } });
  assert.ok((await provider.generateFeedbackExplanation({ violation })).explanation);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1]);
});

for (const content of ['{', '{"explanation":"text","isCorrect":true}', '{"explanation":""}']) {
  test(`invalid content falls back to supplied reviewed feedback: ${content}`, async t => {
    key(t);
    let calls = 0;
    const provider = new OpenAIProvider({ fetchImpl: async () => { calls++; return response(content); } });
    const service = createAIFeedbackService({ provider, reviewedFeedback: { NEG_TRUE_NOT_INVERTED: 'Reviewed test fixture.' } });
    assert.deepEqual(await service.explainDiagnostic({ violations: [violation] }), {
      status: 'reviewed', explanation: 'Reviewed test fixture.',
    });
    assert.equal(calls, 2);
  });
}

for (const stage of ['headers', 'body', 'retry']) {
  test(`deadline bounds ${stage} and preserves reviewed fallback`, async t => {
    key(t);
    let signal;
    let calls = 0;
    const never = () => new Promise(() => {});
    const provider = new OpenAIProvider({ timeoutMs: 40, fetchImpl: async (_, options) => {
      calls++;
      signal = options.signal;
      if (stage === 'retry' && calls === 1) return response('{');
      return stage === 'body' ? { ok: true, json: never } : never();
    } });
    const start = performance.now();
    const result = await createAIFeedbackService({ provider, reviewedFeedback: {
      NEG_TRUE_NOT_INVERTED: 'Reviewed test fixture.',
    } }).explainDiagnostic({ violations: [violation] });
    assert.equal(result.status, 'reviewed');
    assert.ok(performance.now() - start < 1000);
    assert.equal(signal.aborted, true);
    assert.equal(calls, stage === 'retry' ? 2 : 1);
  });
}

test('HTTP and transport failures are sanitized and not retried', async t => {
  key(t);
  for (const fetchImpl of [async () => { throw new Error('secret request details'); }, async () => ({ ok: false })]) {
    let calls = 0;
    const provider = new OpenAIProvider({ fetchImpl: (...args) => { calls++; return fetchImpl(...args); } });
    await assert.rejects(provider.generateFeedbackExplanation({ violation }), error => {
      assert.doesNotMatch(error.message, /secret|test-placeholder/);
      return error.name === 'AIGenerationError';
    });
    assert.equal(calls, 1);
  }
});

test('missing key makes no request and invalid deadline is rejected', async t => {
  key(t, '');
  const provider = new OpenAIProvider({ fetchImpl: () => assert.fail('unexpected network') });
  await assert.rejects(provider.generateFeedbackExplanation({ violation }), { code: 'missing-key' });
  assert.throws(() => new OpenAIProvider({ timeoutMs: 5000 }), /4500/);
});

test('exercise adapter retains prompt and deterministic validation rejects a wrong answer', async t => {
  key(t);
  const exercisePrompt = buildExercisePrompt({ connectiveType: 'negation' });
  const provider = new OpenAIProvider({ fetchImpl: async (_, options) => {
    assert.equal(JSON.parse(options.body).messages[1].content, exercisePrompt.user);
    return response(JSON.stringify({ formula: '¬p', variableAssignment: { p: true }, proposedCorrectValue: true }));
  } });
  const { result } = await createAIExerciseService({ provider }).generate({ connectiveType: 'negation' });
  assert.equal(result.validationStatus, 'failed');
  assert.equal(result.exercise, null);
});
