import { ApplicationError } from '../errors.js';

export function createResearchConsentService({ researchConsents, config = { required: false, document: null } } = {}) {
  if (config.required && (!config.document || !researchConsents)) {
    throw new Error('Required research consent needs a published document and repository.');
  }
  const { required, document } = config;
  async function status(studentId) {
    const record = required ? await researchConsents.find(studentId, document.hash) : null;
    return { required, accepted: Boolean(record), document, acceptedAt: record?.acceptedAt ?? null };
  }
  return {
    status,
    async accept(studentId, body) {
      if (!required) throw new ApplicationError(409, 'RESEARCH_CONSENT_UNAVAILABLE', 'Research enrollment is not enabled.');
      const keys = ['researchConsent', 'privacyAcknowledged', 'version', 'documentHash'];
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== keys.length ||
          !keys.every(key => Object.hasOwn(body, key)) || body.researchConsent !== true || body.privacyAcknowledged !== true ||
          typeof body.version !== 'string' || typeof body.documentHash !== 'string') {
        throw new ApplicationError(400, 'INVALID_REQUEST', 'Explicit research consent and privacy acknowledgment are required for the displayed document.');
      }
      if (body.version !== document.version || body.documentHash !== document.hash) {
        throw new ApplicationError(409, 'CONSENT_DOCUMENT_CHANGED', 'The research information changed. Read the current document before continuing.');
      }
      const record = await researchConsents.accept(studentId, document);
      return { required, accepted: true, document, acceptedAt: record.acceptedAt };
    },
    async requireAccepted(studentId) {
      if (required && !(await researchConsents.find(studentId, document.hash))) {
        throw new ApplicationError(403, 'RESEARCH_CONSENT_REQUIRED', 'Read the research information and provide consent and privacy acknowledgment before continuing.');
      }
    },
  };
}
