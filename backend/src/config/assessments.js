// ASSESSMENTS: on (default) is the study flow. off is for a demonstration or trial session only:
// no new pre-test, post-test or CTA can be started and practice opens without the pre-test.
// A test already in progress can still be finished, so nobody is stuck. Never use off while
// collecting study data: practice before the pre-test would spoil that account's pre-test.
export const ASSESSMENTS_OFF_MESSAGE = 'Tests and tasks are turned off for this session.';

export function loadAssessments(env = process.env) {
  const value = env.ASSESSMENTS?.trim() || 'on';
  if (!['on', 'off'].includes(value)) throw new Error('ASSESSMENTS must be on or off.');
  return value === 'on';
}
