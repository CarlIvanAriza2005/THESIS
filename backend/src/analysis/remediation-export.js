import { createHmac, randomBytes } from 'node:crypto';
import { createRepositories } from '../persistence/repositories.js';
import { attemptEvidence } from '../domain/rule-engine/remediation-episodes.js';
import { episodeMetrics, summarizeEpisodes } from './remediation-metrics.js';
import { SESSION_GAP_MINUTES, reconstructSessions, sessionColumns, summarizeSessions } from './sessions.js';
import { parseFormula } from '../domain/logic/formula-parser.js';

const PREFIX_CONNECTIVE = { NEG: 'negation', AND: 'conjunction', OR: 'disjunction', IMP: 'implication', IFF: 'biconditional' };
import { REMEDIATION_EPISODE_VERSION, REMEDIATION_PROFILE_VERSION, MASTERY_RULE_VERSION, REMEDIATION_RESOLVE_STREAK,
  REMEDIATION_ESCALATE_RELAPSES } from '../config/policy-constants.js';
import { answerPatterns } from './effort.js';

export const CAVEATS = Object.freeze([
  'Episodes are derived retrospectively from stored practice attempts using remediation-v2 rules, whether or not the Study Plan was enabled or viewed. Study Plan exposure is not logged.',
  'Rates are proportions of attempts that tested the misconception; samples per student are small. They describe what happened, not what caused it.',
  `Sessions are reconstructed from timestamps: activity separated by more than ${SESSION_GAP_MINUTES} minutes starts a new session. A submitted test counts as continuous activity from start to submission; a practice attempt counts at the moment it was submitted, so time spent before the first and after the last attempt of a session is not observed.`,
  `remediation-v2 thresholds (resolve after ${REMEDIATION_RESOLVE_STREAK}, flag after ${REMEDIATION_ESCALATE_RELAPSES} relapses) and the five remediation-proposed templates are adviser-approved, as reported by the author on 2026-11-23. The level fallback and Study Plan titles are still pending adviser approval.`,
]);

// Reads everything in one READ ONLY transaction. Only students with a recorded
// research consent are included unless includeAllStudents (testing only).
// Student IDs are replaced by keyed pseudonyms; no email, formula, or answer is exported.
// testAccounts: emails or student IDs (from test-accounts.txt). Matching happens here, where the
// identities are, and only a testAccount flag leaves the database. Every account whose email
// starts with TEST_EMAIL_PREFIX (the browser specs' throwaway accounts) is a test account too.
export const TEST_EMAIL_PREFIX = 'e2e-test-';
// pilotAccounts: emails or student IDs of the pilot (a file, matched here like testAccounts); their
// timings give the Response Time Effort thresholds. Only a pilotAccount flag leaves the database.
// Per-question timing (test_response_timings) is exported as rows; answer patterns are computed
// here from the final answers, and only the flags leave (no answers are exported).
export async function collectRemediationExport(pool, { pseudonymKey, includeAllStudents = false, testAccounts = [], pilotAccounts = [] } = {}) {
  const key = pseudonymKey ?? randomBytes(32).toString('hex');
  const hashed = (prefix, id) => `${prefix}-${createHmac('sha256', key).update(id).digest('hex').slice(0, 12)}`;
  const pseudonym = id => hashed('S', id);
  const testSet = new Set(testAccounts.map(a => a.trim().toLowerCase()).filter(Boolean));
  const pilotSet = new Set(pilotAccounts.map(a => a.trim().toLowerCase()).filter(Boolean));
  const testItems = [], cta = [], violations = [], timings = [], testFlags = [];
  let testAccountsMatched = 0, testAccountsByPrefix = 0, pilotAccountsMatched = 0;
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
    const hasTimingTable = (await client.query(`SELECT to_regclass('test_response_timings') IS NOT NULL AS ok`)).rows[0].ok;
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
      const email = (await client.query('SELECT email FROM students WHERE id = $1', [id])).rows[0]?.email ?? null;
      const listed = testSet.has(id.toLowerCase()) || (email !== null && testSet.has(email.toLowerCase()));
      const byPrefix = email !== null && email.toLowerCase().startsWith(TEST_EMAIL_PREFIX);
      const testAccount = listed || byPrefix;
      if (listed) testAccountsMatched++;
      if (byPrefix) testAccountsByPrefix++;
      const pilotAccount = pilotSet.has(id.toLowerCase()) || (email !== null && pilotSet.has(email.toLowerCase()));
      if (pilotAccount) pilotAccountsMatched++;
      const distinctExercises = (await client.query(
        'SELECT count(DISTINCT exercise_id)::int AS n FROM attempts WHERE student_id = $1 AND adaptive_result IS NOT NULL', [id])).rows[0].n;
      // Item-level test results (no formulas or answers): connective is the item's root connective.
      for (const r of (await client.query(`SELECT s.kind, s.test_set_id AS "testSetId", r.position, e.formula,
          (r.diagnostic->>'isCorrect')::boolean AS correct
        FROM test_sessions s JOIN test_responses r ON r.session_id = s.id JOIN exercises e ON e.id = r.exercise_id
        WHERE s.student_id = $1 AND s.submitted_at IS NOT NULL ORDER BY s.kind, s.test_set_id, r.position`, [id])).rows) {
        testItems.push({ pseudonym: p, kind: r.kind, testSetId: r.testSetId, position: r.position + 1,
          connective: parseFormula(r.formula).type, isCorrect: r.correct === true });
      }
      // Per-question timing (optional, browser-recorded; position 1-based like testItems).
      if (hasTimingTable) for (const t of (await client.query(`SELECT s.kind, s.test_set_id AS "testSetId", t.position, t.active_ms AS "activeMs",
          t.first_answer_ms AS "firstAnswerMs", t.answer_changes AS "answerChanges" FROM test_response_timings t
          JOIN test_sessions s ON s.id = t.session_id WHERE s.student_id = $1 AND s.submitted_at IS NOT NULL
          ORDER BY s.kind, s.test_set_id, t.position`, [id])).rows) {
        timings.push({ pseudonym: p, kind: t.kind, testSetId: t.testSetId, position: t.position + 1, activeMs: t.activeMs,
          firstAnswerMs: t.firstAnswerMs, answerChanges: t.answerChanges });
      }
      // Answer patterns per submitted test, from the final answers in item order; only the flags leave.
      for (const s of (await client.query(`SELECT s.kind, s.test_set_id AS "testSetId",
          array_agg(r.response->>'finalValue' ORDER BY r.position) AS answers FROM test_sessions s JOIN test_responses r ON r.session_id = s.id
          WHERE s.student_id = $1 AND s.submitted_at IS NOT NULL GROUP BY s.id, s.kind, s.test_set_id ORDER BY s.kind, s.test_set_id`, [id])).rows) {
        testFlags.push({ pseudonym: p, kind: s.kind, testSetId: s.testSetId, items: s.answers.length, ...answerPatterns(s.answers) });
      }
      // CTA: one row per rater per submission, in rating order. raw = sum of 12 criterion
      // scores (3 tasks x 4 criteria), only when that rater rated all three tasks.
      const submissions = (await client.query(`SELECT id, instrument_id AS "instrumentId", instrument_review_status AS "reviewStatus"
        FROM cta_submissions WHERE student_id = $1 ORDER BY submitted_at, id`, [id])).rows;
      for (const sub of submissions) {
        const raters = (await client.query(`SELECT r.rater_id AS "raterId", min(r.rated_at) AS first, count(*)::int AS tasks,
            sum(r.logical_accuracy + r.reasoning_explanation + r.connective_application + r.transfer_to_code_context)::int AS raw
          FROM cta_responses p JOIN cta_ratings r ON r.response_id = p.id WHERE p.submission_id = $1
          GROUP BY r.rater_id ORDER BY first, r.rater_id`, [sub.id])).rows;
        const base = { pseudonym: p, submission: hashed('C', sub.id), instrumentId: sub.instrumentId, reviewStatus: sub.reviewStatus };
        if (!raters.length) cta.push({ ...base, rater: null, raterOrder: null, tasksRated: 0, raw: null });
        raters.forEach((r, i) => cta.push({ ...base, rater: hashed('R', r.raterId), raterOrder: i + 1, tasksRated: r.tasks,
          raw: r.tasks === 3 ? r.raw : null }));
      }
      for (const v of (await client.query(`SELECT v.violation_identifier AS id, count(*)::int AS n FROM violation_records v
          JOIN attempts a ON a.id = v.attempt_id WHERE a.student_id = $1 AND a.adaptive_result IS NOT NULL GROUP BY 1 ORDER BY 1`, [id])).rows) {
        violations.push({ pseudonym: p, violationIdentifier: v.id, connective: PREFIX_CONNECTIVE[v.id.split('_')[0]], count: v.n });
      }
      students.push({ pseudonym: p, practiceAttempts: history.length, episodesOpened: metrics.length,
        episodesResolved: metrics.filter(m => m.status === 'resolved').length,
        pretestCorrect: score('pretest').correct, pretestTotal: score('pretest').total,
        posttestCorrect: score('posttest').correct, posttestTotal: score('posttest').total, ...sessionColumns(sessions),
        distinctExercises, testAccount, pilotAccount });
      for (const m of metrics) episodes.push({ pseudonym: p, ...m });
    }
    await client.query('ROLLBACK');
    return { students, episodes, testItems, cta, violations, timings, testFlags, summary: {
      testAccounts: { listed: testSet.size, matched: testAccountsMatched, emailPrefix: TEST_EMAIL_PREFIX, byEmailPrefix: testAccountsByPrefix },
      pilotAccounts: { listed: pilotSet.size, matched: pilotAccountsMatched }, timingTable: hasTimingTable,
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
  const headers = [...new Set(rows.flatMap(r => Object.keys(r)))];
  return [headers.join(','), ...rows.map(r => headers.map(h => cell(r[h])).join(','))].join('\n') + '\n';
}
