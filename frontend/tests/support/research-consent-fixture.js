import { prepareResearchConsentDocument } from '../../../backend/src/config/research-consent.js';

export const CONSENT_API = 'http://127.0.0.1:3187/api/v1';
export const CONSENT_ORIGIN = 'http://127.0.0.1:5187';
export const TEST_PASSWORD = 'consent-browser-test-password';
export const TEST_ACCOUNTS = {
  existing: 'consent-existing@example.test',
  decline: 'consent-decline@example.test',
  saveError: 'consent-save-error@example.test',
  statusError: 'consent-status-error@example.test',
};

// Synthetic test information only; never a participant-facing study document.
export const TEST_CONSENT_DOCUMENT = prepareResearchConsentDocument({
  version: 'browser-test-v1',
  published: true,
  content: {
    researchConsent: {
      title: 'Test research information',
      purpose: 'This synthetic study document verifies the consent interface.',
      procedures: 'Test participants complete propositional logic exercises.',
      risksAndBenefits: 'This is automated test content with no research participation.',
      voluntaryParticipation: 'Participation is voluntary and declining leaves no acceptance record.',
      withdrawal: 'Use the test researcher contact to request withdrawal.',
      contact: 'Test researcher: researcher@example.test.',
    },
    privacyAcknowledgment: {
      title: 'Test privacy information',
      dataCollected: 'The test stores account details, exercise responses, and acknowledgments.',
      dataUse: 'Test records verify the application behavior.',
      accessAndSharing: 'Only the isolated test process accesses this temporary database.',
      retention: 'The temporary database is discarded when the test server exits.',
      withdrawalAndDeletion: 'Deletion requests in this synthetic document go to the test researcher.',
      aiProcessing: 'No external AI service is called by these automated tests.',
      contact: 'Test privacy contact: privacy@example.test.',
    },
  },
});
