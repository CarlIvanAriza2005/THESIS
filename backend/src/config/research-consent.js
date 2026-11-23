import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SECTION_FIELDS = {
  researchConsent: ['title', 'purpose', 'procedures', 'risksAndBenefits', 'voluntaryParticipation', 'withdrawal', 'contact'],
  privacyAcknowledgment: ['title', 'dataCollected', 'dataUse', 'accessAndSharing', 'retention', 'withdrawalAndDeletion', 'aiProcessing', 'contact'],
};

function exactKeys(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

// Publication is an explicit operator decision, not evidence of ethics approval.
// Canonical field ordering makes the hash independent of JSON key ordering.
export function prepareResearchConsentDocument(input) {
  if (!exactKeys(input, ['version', 'published', 'content']) || input.published !== true ||
      typeof input.version !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(input.version) ||
      !exactKeys(input.content, Object.keys(SECTION_FIELDS))) {
    throw new Error('Research consent requires a published, versioned document with both information sections.');
  }
  const content = {};
  for (const [section, fields] of Object.entries(SECTION_FIELDS)) {
    if (!exactKeys(input.content[section], fields)) throw new Error(`Invalid research consent section: ${section}.`);
    content[section] = {};
    for (const field of fields) {
      const value = input.content[section][field];
      if (typeof value !== 'string' || !value.trim() || value.length > 12000) {
        throw new Error(`Research consent field ${section}.${field} must contain published information.`);
      }
      // The drafted config/research-consent.json marks unfinished text this way; never show it to participants.
      if (value.includes('[FILL IN')) {
        throw new Error(`Research consent field ${section}.${field} still contains a [FILL IN] placeholder.`);
      }
      content[section][field] = value.trim();
    }
    Object.freeze(content[section]);
  }
  Object.freeze(content);
  const hash = createHash('sha256').update(JSON.stringify({ version: input.version, content })).digest('hex');
  return Object.freeze({ version: input.version, hash, content });
}

export function loadResearchConsentConfig(env = process.env) {
  const mode = env.RESEARCH_CONSENT_MODE ?? 'disabled';
  if (!['disabled', 'required'].includes(mode)) throw new Error('Invalid RESEARCH_CONSENT_MODE; use disabled or required.');
  if (mode === 'disabled') return { required: false, document: null };
  if (!env.RESEARCH_CONSENT_FILE?.trim()) throw new Error('RESEARCH_CONSENT_FILE is required when research consent is required.');
  let input;
  try { input = JSON.parse(readFileSync(env.RESEARCH_CONSENT_FILE, 'utf8')); }
  catch { throw new Error('Unable to read RESEARCH_CONSENT_FILE as JSON.'); }
  return { required: true, document: prepareResearchConsentDocument(input) };
}
