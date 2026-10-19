import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenAIProvider } from '../../src/integrations/ai/providers/openai-provider.js';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { assessResponse } from '../../src/domain/diagnostics/assess-response.js';
import { createAIFeedbackService } from '../../src/application/services/ai-feedback.service.js';

test('live gpt-5-mini round-trips the NEG_TRUE_NOT_INVERTED example', {
  skip: !process.env.OPENAI_API_KEY?.trim(), timeout: 5000,
}, async t => {
  const { diagnostic } = assessResponse(parseFormula('p ∧ ¬q'), { p: true, q: true }, {
    finalValue: 'true', intermediateValues: [{ operationPath: '/right', value: 'true' }],
  });
  assert.equal(diagnostic.violations[0].violationIdentifier, 'NEG_TRUE_NOT_INVERTED');
  const before = structuredClone(diagnostic);
  let calls = 0;
  const provider = new OpenAIProvider({ fetchImpl: (...args) => {
    // This smoke test spends at most one real request, even on malformed output.
    if (++calls > 1) throw new Error('Live smoke test allows one request.');
    return fetch(...args);
  } });
  const started = performance.now();
  const result = await createAIFeedbackService({ provider }).explainDiagnostic(diagnostic);
  assert.equal(result.status, 'generated', 'Real generation failed or exceeded the 4.5-second deadline.');
  assert.equal(calls, 1);
  assert.ok(performance.now() - started < 5000);
  assert.ok(result.explanation.trim());
  assert.deepEqual(diagnostic, before);
  t.diagnostic(`Real gpt-5-mini explanation: ${result.explanation}`);
});
