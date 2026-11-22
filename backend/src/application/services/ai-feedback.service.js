import { buildFeedbackPrompt } from '../../integrations/ai/prompts/index.js';
import { buildFeedbackPromptV5, annotationContextFor, FEEDBACK_PROMPT_VERSIONS } from '../../integrations/ai/prompts/feedback-v5.js';
import { MockAIProvider } from '../../integrations/ai/providers/mock-provider.js';
import { templateAnnotationFor } from '../../domain/logic/template-association.js';

// promptVersion 'v4' (default) keeps feedback-prompt-v4 for every request. 'v5'
// adds annotation reference material only for an explicitly associated, annotated
// template whose documented reasoning error produces the violation; else v4.
export function createAIFeedbackService({ provider = new MockAIProvider(), assessmentService, reviewedFeedback = {}, feedbackAudit,
  fallbackVersion = null, testRepository, exerciseReader, promptVersion = 'v4' } = {}) {
  if (!FEEDBACK_PROMPT_VERSIONS.includes(promptVersion)) throw new TypeError('promptVersion must be v4 or v5.');
  async function annotationContext(diagnostic, violation) {
    if (promptVersion !== 'v5' || !exerciseReader || !violation) return null;
    try { return annotationContextFor(templateAnnotationFor(await exerciseReader.findById(diagnostic.exerciseId)), violation); }
    catch { return null; } // Reference material is optional; never block feedback on it.
  }
  async function explainDiagnostic(diagnostic, violationIndex = 0, variantIndex = 0, context = null) {
    if (!Number.isInteger(violationIndex) || violationIndex < 0 || !diagnostic?.violations?.[violationIndex]) {
      return { status: 'not-applicable', explanation: null };
    }
    // Never hand the provider the original diagnostic object or a shared reference.
    const violation = structuredClone(diagnostic.violations[violationIndex]);
    // Only application-supplied, reviewed content may serve as a fallback.
    const reviewed = Object.hasOwn(reviewedFeedback, violation.violationIdentifier)
      ? reviewedFeedback[violation.violationIdentifier] : null;
    const fallback = () => typeof reviewed === 'string' && reviewed.trim()
      ? { status: 'reviewed', explanation: reviewed.trim() }
      : { status: 'unavailable', explanation: null };
    const prompt = context ? buildFeedbackPromptV5(violation, context) : buildFeedbackPrompt(violation);
    try {
      const result = await provider.generateFeedbackExplanation({ violation, prompt, variantIndex });
      if (!result || typeof result !== 'object' || Object.keys(result).length !== 1 ||
          !Object.hasOwn(result, 'explanation') || typeof result.explanation !== 'string' ||
          !result.explanation.trim() || result.explanation.length > 4000 || /[<>\u0000-\u0008]/.test(result.explanation)) {
        return fallback();
      }
      return { status: 'generated', explanation: result.explanation.trim() };
    } catch { return fallback(); }
  }
  return {
    // Trusted internal diagnostic body only, not an API accepting arbitrary diagnoses.
    explainDiagnostic,
    async explainAttempt({ attemptId, studentId, violationIndex = 0, variantIndex = 0, deliver = value => value }) {
      if (!assessmentService) throw new Error('Assessment service is required to retrieve diagnostics.');
      const epoch = await testRepository?.feedbackEpoch(studentId);
      const diagnostic = await assessmentService.retrieve({ attemptId, studentId });
      // Snapshot trusted association before awaiting the provider. IDs never come
      // from provider output and are not passed to it.
      const association = { attemptId: diagnostic.attemptId, exerciseId: diagnostic.exerciseId };
      const violation = diagnostic.violations?.[violationIndex];
      const context = await annotationContext(diagnostic, violation);
      // Audit the version actually sent: v5 only when reference material was included.
      const auditId = await feedbackAudit?.start({ attemptId: association.attemptId,
        violationIdentifier: violation?.violationIdentifier ?? null,
        provider: provider.providerName ?? (provider instanceof MockAIProvider ? 'mock' : 'custom'),
        model: provider.model ?? null,
        promptVersion: violation ? buildFeedbackPromptV5(violation, context).version : 'feedback-prompt-v4',
        fallbackVersion });
      const { status, explanation } = await explainDiagnostic(diagnostic, violationIndex, variantIndex, context);
      // Do not deliver an unaudited response if the persistence write fails.
      if (auditId) await feedbackAudit.complete(auditId, { outcome: status === 'reviewed' ? 'fallback' : status, explanation });
      const result = { ...association, status, explanation };
      return testRepository
        ? testRepository.deliverFeedback(studentId, epoch, () => deliver(result))
        : deliver(result);
    },
  };
}
