import { parseTruthValue } from '../diagnostics/response-parser.js';
import { stepExposures } from '../diagnostics/misconception-exposure.js';
import { VIOLATION_IDENTIFIERS } from '../diagnostics/rule-violation-identifier.js';
import { REMEDIATION_RESOLVE_STREAK, REMEDIATION_ESCALATE_RELAPSES, REMEDIATION_EPISODE_VERSION } from '../../config/policy-constants.js';

// remediation-v2. Thresholds adviser-approved, as reported by the author on 2026-11-23; level
// fallback and Study Plan titles still pending. Pure: derived from the
// stored attempt history on every read, so it can't drift from the evidence.

// What one submitted attempt shows about each misconception the item could
// reveal: 'violated' if the student answered such a step wrongly, 'correct' if
// they answered every such step they responded to correctly. Unanswered or
// unparseable steps are not evidence.
export function attemptEvidence(formula, variableAssignment, response) {
  const evidence = {};
  const answers = new Map((response?.intermediateValues ?? []).map(v => [v.operationPath, v.value]));
  for (const step of stepExposures(formula, variableAssignment)) {
    const raw = step.path === '/' ? response?.finalValue : answers.get(step.path);
    if (raw === undefined) continue;
    const parsed = parseTruthValue(raw ?? null);
    if (parsed.status !== 'evaluated') continue;
    const outcome = parsed.value === step.value ? 'correct' : 'violated';
    if (evidence[step.violationIdentifier] !== 'violated') evidence[step.violationIdentifier] = outcome;
  }
  return evidence;
}

// attempts: oldest to newest, each { attemptId, evidence, profile } where
// evidence comes from attemptEvidence and profile is the stored profile-v1.
// Rules:
//   open      when profile-v1 marks a violation persistent and no episode for it is open
//   progress  each later attempt with 'correct' evidence adds 1 to the streak
//   relapse   'violated' evidence resets the streak and counts a relapse
//   escalate  REMEDIATION_ESCALATE_RELAPSES relapses flag the episode for support
//   resolve   REMEDIATION_RESOLVE_STREAK consecutive correct attempts close it
// A resolved misconception that becomes persistent again opens a new episode.
export function deriveRemediationEpisodes(attempts) {
  if (!Array.isArray(attempts)) throw new TypeError('Attempt history must be an array.');
  const episodes = [];
  const open = new Map();
  for (const attempt of attempts) {
    if (!attempt || typeof attempt.attemptId !== 'string' || !attempt.evidence || typeof attempt.evidence !== 'object') {
      throw new TypeError('Each attempt needs an attemptId and evidence.');
    }
    for (const [violationIdentifier, outcome] of Object.entries(attempt.evidence)) {
      const episode = open.get(violationIdentifier);
      if (!episode) continue;
      if (outcome === 'violated') {
        episode.streak = 0;
        episode.relapses++;
        if (episode.relapses >= REMEDIATION_ESCALATE_RELAPSES && !episode.escalated) {
          episode.escalated = true;
          episode.escalatedAt = attempt.attemptId;
        }
      } else if (outcome === 'correct' && ++episode.streak >= REMEDIATION_RESOLVE_STREAK) {
        episode.status = 'resolved';
        episode.resolvedAt = attempt.attemptId;
        open.delete(violationIdentifier);
      }
    }
    // Opening after applying evidence: the triggering failure is not a relapse.
    const profile = attempt.profile;
    if (profile?.type === 'persistent-misconception') {
      for (const violationIdentifier of profile.evidence?.repeatedViolations ?? []) {
        if (!VIOLATION_IDENTIFIERS.includes(violationIdentifier) || open.has(violationIdentifier)) continue;
        const episode = { violationIdentifier, version: REMEDIATION_EPISODE_VERSION, status: 'open', openedAt: attempt.attemptId,
          streak: 0, required: REMEDIATION_RESOLVE_STREAK, relapses: 0, escalated: false, escalatedAt: null, resolvedAt: null };
        episodes.push(episode);
        open.set(violationIdentifier, episode);
      }
    }
  }
  return episodes;
}
