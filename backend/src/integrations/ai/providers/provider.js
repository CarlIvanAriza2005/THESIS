/**
 * Provider-neutral boundary. Implementations return untrusted content only.
 * generateFeedbackExplanation({ violation, prompt, variantIndex }) resolves to
 * { explanation: string }.
 * prompt is { version, system, user }. variantIndex is a deterministic mock
 * selection control, not a difficulty level. No provider returns validation state.
 * AI is used only for feedback explanations (author decision 2026-11-25): AI-generated
 * exercise variants were removed, with generateExerciseVariant.
 */
export class AIProvider {
  async generateFeedbackExplanation(_request) { throw new Error('Provider method not implemented.'); }
}
