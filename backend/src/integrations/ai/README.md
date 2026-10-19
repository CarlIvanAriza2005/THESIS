# AI integration

`providers/provider.js` documents the asynchronous provider-neutral interface. `MockAIProvider` is the default, makes no network calls, uses no environment variables or API keys, and returns two canned variants per connective. `variantIndex` chooses reproducibly; there is no hidden counter or random content selection.

`prompts/index.js` constructs real versioned system/user templates. Provider inputs always include the rendered prompt, even though the mock ignores its text. Prompts contain only the selected violation evidence, never student identity or credentials. Evidence is data, not instructions. The [rendered example](../../../../docs/ai-feedback-prompt-example.md) shows the actual wording.

Application entry points:

- `createAIFeedbackService({ provider, assessmentService }).explainAttempt({ attemptId, studentId, violationIndex, variantIndex })` reads the owner-scoped diagnostic through the existing assessment service. `explainDiagnostic(diagnostic, ...)` accepts a trusted internal diagnostic directly for composition/tests. It is not a public route accepting arbitrary client-supplied violations.
- `explainAttempt` returns `{ attemptId, exerciseId, status, explanation }`. Both IDs are snapshotted locally from the authorized diagnostic lookup before awaiting the provider; neither is sent to or read from the provider. The envelope also applies to `unavailable` and `not-applicable` results. `explainDiagnostic` retains its lower-level `{ status, explanation }` result. There are no merges into authoritative diagnostics. Provider inputs are detached copies. Unexpected fields, empty/oversized output, markup, and provider failures produce `unavailable`; an absent supported violation produces `not-applicable` without a provider call. Plain text must still be rendered as text, never injected as HTML. Shape checks do not prove natural-language factual accuracy.
- `createAIExerciseService({ provider }).generate({ connectiveType, variantIndex })` returns `{ pending, result }`, containing the two contract states for inspection. IDs are transient, not persisted. Provider and candidate failures return failed generation validation with a separately revalidated fallback exercise, or null when unavailable; `result.source` distinguishes these cases.

The pure `domain/logic/exercise-candidate-validator.js` checks exact candidate fields, parses the complete formula, verifies exact Boolean assignments, independently evaluates the answer, and checks the requested root connective. Root matching is a generation convention, not a mastery attribution rule. `passed` does not certify difficulty, instructional quality, or adaptive assignment eligibility. No failed candidate is silently repaired or approved.

Exercise generation now supports explicit Level 1/2/3 constraints using the deterministic difficulty policy. Existing assessment endpoint shapes remain unchanged.

## OpenAI provider

Inject `new OpenAIProvider()` from `providers/openai-provider.js` into either service to use the exact model `gpt-5-mini`. The default remains the mock, so ordinary tests need no paid requests. Set `OPENAI_API_KEY` in the backend environment (or the ignored `backend/.env`); the adapter reads it only from the environment and never logs keys or raw API errors. Native Node fetch is used; no additional dependency is required.

The adapter sends existing system/user templates unchanged with Chat Completions JSON mode and minimal reasoning effort. It parses and checks output shape, retrying malformed JSON or invalid shape once with the same prompt. One 4500 ms deadline covers both requests and body reads; timeout aborts the request and fails generation. HTTP errors, refusals, incomplete responses, and transport failures fail without retry. This bounds generation waiting, not a guarantee that the whole HTTP route including database work completes within five seconds. Exercise correctness remains the deterministic validator's responsibility.

For feedback, supply `reviewedFeedback`, an application-owned map from violation identifier to reviewed plain-text explanation, to `createAIFeedbackService({ provider: new OpenAIProvider(), reviewedFeedback })`. Generation failure then returns `{ status: 'reviewed', explanation }` with that approved text. Without an entry it returns `{ status: 'unavailable', explanation: null }`; callers must retain their reviewed feedback. This workspace has no reviewed feedback catalog, so the adapter does not invent one. Exercise generation errors use the validated-exercise fallback; failed candidates are never delivered as approved exercises.

Run the live smoke test from `backend` with:

```sh
node --env-file-if-exists=.env --test tests/integration/openai-provider.test.js
```

It is skipped when `OPENAI_API_KEY` is absent. When present, it makes at most one paid request for the same `p ∧ ¬q` / `NEG_TRUE_NOT_INVERTED` diagnostic shown in the rendered prompt example, verifies a generated response within the deadline, and prints the real explanation for comparison. A timeout or API failure fails the test rather than passing with fallback text. `npm test` also discovers this test, so an exported key enables it there too. The unit tests use fake transports and never spend money.

API references: [GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini), [JSON mode](https://developers.openai.com/api/docs/guides/structured-outputs#json-mode).

Feedback prompt v4 supplies three varied style examples. OpenAI feedback is limited server-side to 35 whitespace-delimited tokens (standalone symbols count; hyphenated words count as one). Overlong feedback uses the same single retry as invalid JSON, within the original 4500 ms total deadline. Exhaustion or timeout reaches the existing application-supplied reviewed-feedback fallback. The mock remains unchanged.

For production exercise generation inject `exerciseCatalog: repositories.exerciseCatalog` with `provider: new OpenAIProvider()` and pass `{ connectiveType, difficulty }`. See the Exercise candidate generation v2 section in `docs/api-contracts.md` for validation, source/fallback semantics, and the shared deadline. Semantic failures never get repaired. Generated content remains unpersisted.
