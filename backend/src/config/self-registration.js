// STUDENT_SELF_REGISTRATION: true (default) keeps the public sign-up; false rejects student
// sign-up because researchers pre-create the participant accounts (author decision 2026-11-25,
// scripts/create-participants.js). Sign-in is unaffected.
export const REGISTRATION_CLOSED_MESSAGE = 'Use the account on your slip.';

export function loadSelfRegistration(env = process.env) {
  const value = env.STUDENT_SELF_REGISTRATION?.trim() || 'true';
  if (!['true', 'false'].includes(value)) throw new Error('STUDENT_SELF_REGISTRATION must be true or false.');
  return value === 'true';
}
