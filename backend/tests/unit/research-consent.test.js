import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { loadResearchConsentConfig, prepareResearchConsentDocument } from '../../src/config/research-consent.js';
import { createResearchConsentService } from '../../src/application/services/research-consent.service.js';
import { researchConsentFixture } from '../fixtures/research-consent.js';

test('consent config defaults to disabled and required mode rejects missing files and drafts', () => {
  assert.deepEqual(loadResearchConsentConfig({}), { required: false, document: null });
  assert.throws(() => loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'typo' }), /Invalid RESEARCH_CONSENT_MODE/);
  assert.throws(() => loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'required' }), /RESEARCH_CONSENT_FILE is required/);
  assert.throws(() => loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'required', RESEARCH_CONSENT_FILE: join(tmpdir(), randomUUID()) }), /Unable to read/);
  const draft = fileURLToPath(new URL('../../config/research-consent.example.json', import.meta.url));
  assert.throws(() => loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'required', RESEARCH_CONSENT_FILE: draft }), /published/);
});

test('required consent config loads complete published JSON and rejects malformed JSON', () => {
  const path = join(tmpdir(), `consent-test-${randomUUID()}.json`);
  try {
    writeFileSync(path, JSON.stringify(researchConsentFixture()));
    const config = loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'required', RESEARCH_CONSENT_FILE: path });
    assert.equal(config.required, true);
    assert.equal(config.document.version, 'test-v1');
    writeFileSync(path, '{broken');
    assert.throws(() => loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'required', RESEARCH_CONSENT_FILE: path }), /Unable to read/);
  } finally { unlinkSync(path); }
});

test('consent document requires both complete text sections and explicit publication', () => {
  const invalid = [null, [], {}, { ...researchConsentFixture(), published: false }];
  for (const value of ['', ' ', 42, 'x'.repeat(12001)]) {
    const input = researchConsentFixture();
    input.content.privacyAcknowledgment.retention = value;
    invalid.push(input);
  }
  const incomplete = researchConsentFixture();
  delete incomplete.content.researchConsent.withdrawal;
  invalid.push(incomplete, { ...researchConsentFixture(), version: 'invalid version' });
  for (const input of invalid) assert.throws(() => prepareResearchConsentDocument(input));
});

test('consent hash is canonical, changes with content/version, and document is immutable', () => {
  const original = researchConsentFixture();
  const document = prepareResearchConsentDocument(original);
  const reordered = structuredClone(original);
  reordered.content.researchConsent = Object.fromEntries(Object.entries(reordered.content.researchConsent).reverse());
  assert.deepEqual(prepareResearchConsentDocument(reordered), document);
  reordered.content.researchConsent.procedures += ' Revised.';
  assert.notEqual(prepareResearchConsentDocument(reordered).hash, document.hash);
  assert.notEqual(prepareResearchConsentDocument(researchConsentFixture('test-v2')).hash, document.hash);
  assert.throws(() => { document.content.privacyAcknowledgment.retention = 'changed'; }, TypeError);
  assert.match(document.hash, /^[a-f0-9]{64}$/);
});

test('disabled consent never records acceptance and required service needs its repository', async () => {
  const service = createResearchConsentService();
  assert.deepEqual(await service.status('test'), { required: false, accepted: false, document: null, acceptedAt: null });
  await service.requireAccepted('test');
  await assert.rejects(service.accept('test', {}), error => error.status === 409 && error.code === 'RESEARCH_CONSENT_UNAVAILABLE');
  assert.throws(() => createResearchConsentService({ config: { required: true, document: null } }), /published document and repository/);
});

test('the deployed consent file is published with no placeholders, and placeholders are refused', () => {
  // consent-v1 was filled and published on 2026-11-24; consent-v2 (2026-11-25) changed the procedures
  // text for the 15-question tests; consent-v3 (2026-11-26) is a plainer rewrite for the one-button
  // "I agree" page, with no school section and the questionnaire given on paper; consent-v4
  // (2026-11-27) changes only the procedures text to the 20-question v6 tests; consent-v5 (2026-12-05)
  // removes the CTA tasks and "Critical Thinking Skills" from the title (adviser decision).
  const path = fileURLToPath(new URL('../../config/research-consent.json', import.meta.url));
  const { required, document } = loadResearchConsentConfig({ RESEARCH_CONSENT_MODE: 'required', RESEARCH_CONSENT_FILE: path });
  assert.equal(required, true);
  assert.equal(document.version, 'consent-v5');
  assert.doesNotMatch(JSON.stringify(document.content), /critical thinking|three short tasks|task answers|score the tasks/i);
  assert.match(document.content.researchConsent.voluntaryParticipation, /18 or older/);
  assert.doesNotMatch(JSON.stringify(document.content), /school section|ticking/i);
  assert.match(document.content.researchConsent.procedures, /20-question pre-test/);
  assert.match(document.content.researchConsent.procedures, /20-question post-test/);
  assert.doesNotMatch(JSON.stringify(document.content), /25-question/);
  const input = researchConsentFixture();
  input.content.researchConsent.contact = 'Researcher: [FILL IN: name and email]';
  assert.throws(() => prepareResearchConsentDocument(input), /researchConsent\.contact still contains a \[FILL IN\] placeholder/);
});
