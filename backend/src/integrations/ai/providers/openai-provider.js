import { AIProvider } from './provider.js';
import { buildFeedbackPrompt, buildExercisePrompt } from '../prompts/index.js';
import { countFeedbackWords } from '../feedback-word-count.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const feedbackShape = value => exactKeys(value, ['explanation']) && typeof value.explanation === 'string' &&
  Boolean(value.explanation.trim()) && value.explanation.length <= 4000 &&
  countFeedbackWords(value.explanation) <= 35 && !/[<>\u0000-\u0008]/.test(value.explanation);
const exerciseShape = value => exactKeys(value, ['formula', 'variableAssignment', 'proposedCorrectValue']) &&
  typeof value.formula === 'string' && Boolean(value.formula.trim()) && object(value.variableAssignment) &&
  Object.values(value.variableAssignment).every(value => typeof value === 'boolean') && typeof value.proposedCorrectValue === 'boolean';

export class AIGenerationError extends Error {
  constructor(code) {
    super(`AI generation failed (${code}).`);
    this.name = 'AIGenerationError';
    this.code = code;
  }
}

export class OpenAIProvider extends AIProvider {
  get providerName() { return 'openai'; }
  get model() { return 'gpt-5-mini'; }
  constructor({ fetchImpl = globalThis.fetch, timeoutMs = 4500 } = {}) {
    super();
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 4500) {
      throw new TypeError('timeoutMs must be greater than zero and at most 4500.');
    }
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async generateFeedbackExplanation({ violation, prompt = buildFeedbackPrompt(violation) }) {
    return this.generate(prompt, feedbackShape);
  }

  async generateExerciseVariant(request, requestedDifficulty) {
    const { connectiveType, difficulty, prompt = buildExercisePrompt({ connectiveType, difficulty }) } =
      typeof request === 'string' ? { connectiveType: request, difficulty: requestedDifficulty } : request;
    return this.generate(prompt, exerciseShape);
  }

  async generate(prompt, validate) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey?.trim()) throw new AIGenerationError('missing-key');
    const controller = new AbortController();
    let timer;
    // One deadline covers both attempts, including response-body consumption.
    // Racing also bounds a transport that fails to honor the abort signal.
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new AIGenerationError('timeout'));
        controller.abort();
      }, this.timeoutMs);
    });
    const request = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (controller.signal.aborted) throw new AIGenerationError('timeout');
        const response = await this.fetchImpl('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'gpt-5-mini',
            messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
            response_format: { type: 'json_object' },
            reasoning_effort: 'minimal',
            max_completion_tokens: 1024,
            store: false,
          }),
        });
        // Never propagate response bodies, headers, or raw transport errors.
        if (!response.ok) {
          await response.body?.cancel();
          throw new AIGenerationError('http-error');
        }
        try {
          const envelope = await response.json();
          const choice = envelope.choices?.[0];
          if (choice?.message?.refusal) throw new AIGenerationError('refused');
          if (choice?.finish_reason !== 'stop') throw new AIGenerationError('incomplete');
          const result = JSON.parse(choice.message.content);
          if (validate(result)) return result;
        } catch (error) {
          if (error instanceof AIGenerationError) throw error;
        }
        // Retry invalid JSON/shape or overlong feedback once within the deadline.
      }
      throw new AIGenerationError('invalid-json');
    };
    try {
      return await Promise.race([request(), deadline]);
    } catch (error) {
      throw error instanceof AIGenerationError ? error : new AIGenerationError('transport-error');
    } finally {
      clearTimeout(timer);
    }
  }
}
