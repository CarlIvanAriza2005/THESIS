import { buildFeedbackPrompt } from '../../integrations/ai/prompts/index.js';
import { MockAIProvider } from '../../integrations/ai/providers/mock-provider.js';

export function createAIFeedbackService({ provider = new MockAIProvider(), assessmentService, reviewedFeedback = {}, feedbackAudit,
  fallbackVersion = null, testRepository } = {}) {
  async function explainDiagnostic(diagnostic, violationIndex = 0, variantIndex = 0) {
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
    const prompt = buildFeedbackPrompt(violation);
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
      const auditId = await feedbackAudit?.start({ attemptId: association.attemptId,
        violationIdentifier: violation?.violationIdentifier ?? null,
        provider: provider.providerName ?? (provider instanceof MockAIProvider ? 'mock' : 'custom'),
        model: provider.model ?? null, promptVersion: violation ? buildFeedbackPrompt(violation).version : 'feedback-prompt-v4',
        fallbackVersion });
      const { status, explanation } = await explainDiagnostic(diagnostic, violationIndex, variantIndex);
      // Do not deliver an unaudited response if the persistence write fails.
      if (auditId) await feedbackAudit.complete(auditId, { outcome: status === 'reviewed' ? 'fallback' : status, explanation });
      const result = { ...association, status, explanation };
      return testRepository
        ? testRepository.deliverFeedback(studentId, epoch, () => deliver(result))
        : deliver(result);
    },
  };
}
