// Test-only content: these are not approved participant information or terms.
export function researchConsentFixture(version = 'test-v1') {
  const fields = {
    researchConsent: ['title', 'purpose', 'procedures', 'risksAndBenefits', 'voluntaryParticipation', 'withdrawal', 'contact'],
    privacyAcknowledgment: ['title', 'dataCollected', 'dataUse', 'accessAndSharing', 'retention', 'withdrawalAndDeletion', 'aiProcessing', 'contact'],
  };
  return {
    version,
    published: true,
    content: Object.fromEntries(Object.entries(fields).map(([section, names]) => [section,
      Object.fromEntries(names.map(name => [name, `TEST FIXTURE ONLY: ${section} ${name}.`])),
    ])),
  };
}
