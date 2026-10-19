/**
 * Provider-neutral boundary. Implementations return untrusted content only.
 * generateFeedbackExplanation({ violation, prompt, variantIndex }) resolves to
 * { explanation: string }.
 * generateExerciseVariant({ connectiveType, prompt, variantIndex }) resolves to
 * { formula: string, variableAssignment: Record<string, boolean>, proposedCorrectValue: boolean }.
 * prompt is { version, system, user }. variantIndex is a deterministic mock
 * selection control, not a difficulty level. No provider returns validation state.
 * Difficulty is deliberately absent until the assessment policy is defined.
 */
export class AIProvider {
  async generateFeedbackExplanation(_request) { throw new Error('Provider method not implemented.'); }
  async generateExerciseVariant(_request) { throw new Error('Provider method not implemented.'); }
}
