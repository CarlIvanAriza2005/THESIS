import { createHmac, randomBytes } from 'node:crypto';
import { createRepositories } from '../persistence/repositories.js';
import { attemptEvidence } from '../domain/rule-engine/remediation-episodes.js';
import { episodeMetrics, summarizeEpisodes } from './remediation-metrics.js';
import { SESSION_GAP_MINUTES, reconstructSessions, sessionColumns, summarizeSessions } from './sessions.js';
import { REMEDIATION_EPISODE_VERSION, REMEDIATION_PROFILE_VERSION, MASTERY_RULE_VERSION, REMEDIATION_RESOLVE_STREAK,
  REMEDIATION_ESCALATE_RELAPSES } from '../config/policy-constants.js';

export const CAVEATS = Object.freeze([
  'Episodes are derived retrospectively from stored practice attempts using remediation-v2 rules, whether or not the Study Plan was enabled or viewed. Study Plan exposure is not logged.',
  'Rates are proportions of attempts that tested the misconception; samples per student are small. They describe what happened, not what caused it.',
  `Sessions are reconstructed from timestamps: activity separated by more than ${SESSION_GAP_MINUTES} minutes starts a new session. A submitted test counts as continuous activity from start to submission; a practice attempt counts at the moment it was submitted, so time spent before the first and after the last attempt of a session is not observed.`,
  `remediation-v2 thresholds (resolve after ${REMEDIATION_RESOLVE_STREAK}, flag after ${REMEDIATION_ESCALATE_RELAPSES} relapses) and the five remediation-proposed templates are adviser-approved, as reported by the author on 2026-11-23. The level fallback and Study Plan titles are still pending adviser approval.`,
]);

// Reads everything in one READ ONLY transaction. Only students with a recorded
// research consent are included unless includeAllStudents (testing only).
// Student IDs are replaced by keyed pseudonyms; no email, formula, or answer is exported.
export async function collectRemediationExport(pool, { pseudonymKey, includeAllStudents = false } = {}) {
  const key = pseudonymKey ?? randomBytes(32).toString('hex');
  const pseudonym = id => `S-${createHmac('sha256', key).update(id).digest('hex').slice(0, 12)}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const hasConsentTable = (await client.query(`SELECT to_regclass('research_acknowledgments') IS NOT NULL AS ok`)).rows[0].ok;
    if (!hasConsentTable && !includeAllStudents) {
      throw new Error('research_acknowledgments table is missing (migration 009). Refusing a research export without consent records.');
    }
    const cohort = includeAllStudents
      ? (await client.query('SELECT DISTINCT student_id AS id FROM attempts WHERE adaptive_result IS NOT NULL ORDER BY 1')).rows
      : (await client.query(`SELECT DISTINCT r.student_id AS id FROM research_acknowledgments r WHERE r.research_consent ORDER BY 1`)).rows;
    const repos = createRepositories({ query: (sql, params) => client.query(sql, params), connect: async () => client });
    const students = [], episodes = [];
    for (const { id } of cohort) {
      const history = await repos.attempts.historyForRemediation(id);
      const metrics = episodeMetrics(history.map(h => ({ attemptId: h.attemptId, profile: h.profile,
        evidence: attemptEvidence(h.formula, h.variableAssignment, h.response) })));
      const tests = (await client.query(`SELECT s.kind, count(r.*)::int AS total,
          count(*) FILTER (WHERE (r.diagnostic->>'isCorrect')::boolean IS TRUE)::int AS correct
        FROM test_sessions s LEFT JOIN test_responses r ON r.session_id = s.id
        WHERE s.student_id = $1 AND s.submitted_at IS NOT NULL GROUP BY s.kind`, [id])).rows;
      const score = kind => tests.find(t => t.kind === kind) ?? { correct: null, total: null };
      const practiceTimes = (await client.query(
        'SELECT submitted_at FROM attempts WHERE student_id = $1 AND adaptive_result IS NOT NULL', [id])).rows;
      const testTimes = (await client.query(
        'SELECT kind, started_at, submitted_at FROM test_sessions WHERE student_id = $1', [id])).rows;
      const sessions = reconstructSessions([
        ...practiceTimes.map(r => ({ kind: 'practice', start: r.submitted_at })),
        ...testTimes.map(r => ({ kind: r.kind, start: r.started_at, end: r.submitted_at ?? undefined })),
      ]);
      const p = pseudonym(id);
      students.push({ pseudonym: p, practiceAttempts: history.length, episodesOpened: metrics.length,
        episodesResolved: metrics.filter(m => m.status === 'resolved').length,
        pretestCorrect: score('pretest').correct, pretestTotal: score('pretest').total,
        posttestCorrect: score('posttest').correct, posttestTotal: score('posttest').total, ...sessionColumns(sessions) });
      for (const m of metrics) episodes.push({ pseudonym: p, ...m });
    }
    await client.query('ROLLBACK');
    return { students, episodes, summary: {
      generatedAt: new Date().toISOString(),
      cohort: includeAllStudents ? 'ALL STUDENTS (TESTING ONLY, NOT FOR RESEARCH USE)' : 'students with recorded research consent',
      pseudonyms: pseudonymKey ? 'keyed (EXPORT_PSEUDONYM_KEY): stable across exports with the same key' : 'random key: not linkable across exports',
      ruleVersions: { remediation: REMEDIATION_EPISODE_VERSION, profile: REMEDIATION_PROFILE_VERSION, mastery: MASTERY_RULE_VERSION },
      thresholds: { resolveStreak: REMEDIATION_RESOLVE_STREAK, escalateRelapses: REMEDIATION_ESCALATE_RELAPSES },
      studentCount: students.length, episodeCount: episodes.length, byMisconception: summarizeEpisodes(episodes),
      sessions: summarizeSessions(students), caveats: CAVEATS,
    } };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

const cell = value => {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
export function toCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  return [headers.join(','), ...rows.map(r => headers.map(h => cell(r[h])).join(','))].join('\n') + '\n';
}
