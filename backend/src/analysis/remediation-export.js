import { createHmac, randomBytes } from 'node:crypto';
import { createRepositories } from '../persistence/repositories.js';
import { attemptEvidence } from '../domain/rule-engine/remediation-episodes.js';
import { episodeMetrics, summarizeEpisodes } from './remediation-metrics.js';
import { SESSION_GAP_MINUTES, reconstructSessions, sessionColumns, summarizeSessions } from './sessions.js';
import { parseFormula } from '../domain/logic/formula-parser.js';
import { classifyDifficulty } from '../domain/rule-engine/difficulty-classifier.js';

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
const operationCount = node => (node.type === 'variable' ? 0
  : 1 + (node.type === 'negation' ? operationCount(node.operand) : operationCount(node.left) + operationCount(node.right)));
// Per-question timing (test_response_timings) is exported as rows; answer patterns are computed
// here from the final answers, and only the flags leave (no answers are exported).
// Admin accounts (migration 016) are never exported, in any cohort.
// allAccounts (admin dashboard only): every non-admin account, with or without data or consent.
// identities (admin dashboard only, never written to a file): per pseudonym the participant code
// and whether a research consent is recorded. Codes only: no names or emails.
export async function collectRemediationExport(pool, { pseudonymKey, includeAllStudents = false, allAccounts = false, identities: withIdentities = false, testAccounts = [] } = {}) {
  const key = pseudonymKey ?? randomBytes(32).toString('hex');
  const hashed = (prefix, id) => `${prefix}-${createHmac('sha256', key).update(id).digest('hex').slice(0, 12)}`;
  const pseudonym = id => hashed('S', id);
  const testSet = new Set(testAccounts.map(a => a.trim().toLowerCase()).filter(Boolean));
  const testItems = [], ctaResponses = [], violations = [], timings = [], testFlags = [], testViolations = [], mastery = [], practiceByConnective = [], identities = [];
  let testAccountsMatched = 0, testAccountsByPrefix = 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const hasConsentTable = (await client.query(`SELECT to_regclass('research_acknowledgments') IS NOT NULL AS ok`)).rows[0].ok;
    if (!hasConsentTable && !includeAllStudents) {
      throw new Error('research_acknowledgments table is missing (migration 009). Refusing a research export without consent records.');
    }
    const hasAdminTable = (await client.query(`SELECT to_regclass('admin_accounts') IS NOT NULL AS ok`)).rows[0].ok;
    const notAdmin = column => (hasAdminTable ? ` AND NOT EXISTS (SELECT 1 FROM admin_accounts adm WHERE adm.account_id = ${column})` : '');
    const cohort = allAccounts
      ? (await client.query(`SELECT s.id FROM students s WHERE TRUE${notAdmin('s.id')} ORDER BY 1`)).rows
      : includeAllStudents
        ? (await client.query(`SELECT DISTINCT a.student_id AS id FROM attempts a WHERE a.adaptive_result IS NOT NULL${notAdmin('a.student_id')} ORDER BY 1`)).rows
        : (await client.query(`SELECT DISTINCT r.student_id AS id FROM research_acknowledgments r WHERE r.research_consent${notAdmin('r.student_id')} ORDER BY 1`)).rows;
    const hasCodeColumn = (await client.query(`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'students' AND column_name = 'participant_code') AS ok`)).rows[0].ok;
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
      const distinctExercises = (await client.query(
        'SELECT count(DISTINCT exercise_id)::int AS n FROM attempts WHERE student_id = $1 AND adaptive_result IS NOT NULL', [id])).rows[0].n;
      // Item-level test results (no formulas or answers): connective is the item's root connective;
      // level is its difficulty level (2 or 3 on the v4 forms); steps is its number of intermediate
      // steps (operations below the root), for the RTE threshold. carried: the answer was copied from
      // the student's earlier version of the test (migration 017), not given in this session.
      for (const r of (await client.query(`SELECT s.kind, s.test_set_id AS "testSetId", r.position, e.formula,
          (r.diagnostic->>'isCorrect')::boolean AS correct, r.carried_from_session IS NOT NULL AS carried
        FROM test_sessions s JOIN test_responses r ON r.session_id = s.id JOIN exercises e ON e.id = r.exercise_id
        WHERE s.student_id = $1 AND s.submitted_at IS NOT NULL ORDER BY s.kind, s.test_set_id, r.position`, [id])).rows) {
        testItems.push({ pseudonym: p, kind: r.kind, testSetId: r.testSetId, position: r.position + 1,
          connective: parseFormula(r.formula).type, level: classifyDifficulty(parseFormula(r.formula)).level,
          steps: operationCount(parseFormula(r.formula)) - 1, isCorrect: r.correct === true, carried: r.carried === true });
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
      // CTA (ordered multiple choice, scored automatically): one row per answered question of a
      // submitted attempt. level = rubric level of the chosen option; displayedPosition = where that
      // option was shown (1-4); seconds = browser-recorded time on the question.
      for (const r of (await client.query(`SELECT a.id AS "attemptId", a.instrument_id AS "instrumentId", a.instrument_review_status AS "reviewStatus",
          c.task_type AS task, c.question_id AS "questionId", c.criterion, c.option_id AS "optionId", c.level, c.displayed_position AS "displayedPosition",
          c.seconds FROM cta_choice_attempts a JOIN cta_choice_answers c ON c.attempt_id = a.id
          WHERE a.student_id = $1 AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at, a.id, c.question_index`, [id])).rows) {
        ctaResponses.push({ pseudonym: p, attempt: hashed('C', r.attemptId), instrumentId: r.instrumentId, reviewStatus: r.reviewStatus, task: r.task,
          questionId: r.questionId, criterion: r.criterion, optionId: r.optionId, level: r.level, displayedPosition: r.displayedPosition,
          seconds: r.seconds === null ? null : Number(r.seconds) });
      }
      for (const v of (await client.query(`SELECT v.violation_identifier AS id, count(*)::int AS n FROM violation_records v
          JOIN attempts a ON a.id = v.attempt_id WHERE a.student_id = $1 AND a.adaptive_result IS NOT NULL GROUP BY 1 ORDER BY 1`, [id])).rows) {
        violations.push({ pseudonym: p, violationIdentifier: v.id, connective: PREFIX_CONNECTIVE[v.id.split('_')[0]], count: v.n });
      }
      // Mistake codes found in submitted tests (the stored test diagnostics), per test: counts only.
      for (const v of (await client.query(`SELECT s.kind, s.test_set_id AS "testSetId", x->>'violationIdentifier' AS id, count(*)::int AS n
          FROM test_sessions s JOIN test_responses r ON r.session_id = s.id
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.diagnostic->'violations') = 'array' THEN r.diagnostic->'violations' ELSE '[]'::jsonb END) x
          WHERE s.student_id = $1 AND s.submitted_at IS NOT NULL GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`, [id])).rows) {
        if (PREFIX_CONNECTIVE[v.id?.split('_')[0]]) testViolations.push({ pseudonym: p, kind: v.kind, testSetId: v.testSetId, violationIdentifier: v.id,
          connective: PREFIX_CONNECTIVE[v.id.split('_')[0]], count: v.n });
      }
      // Mastery per connective (the stored mastery rule result) and practice attempts per connective.
      for (const m of (await client.query(`SELECT connective_type AS connective, mastery_status = 'mastered' AS mastered
          FROM student_connective_progress WHERE student_id = $1 ORDER BY 1`, [id])).rows) mastery.push({ pseudonym: p, ...m });
      for (const r of (await client.query(`SELECT e.target_connective AS connective, count(*)::int AS attempts, count(*) FILTER (WHERE a.is_correct)::int AS correct
          FROM attempts a JOIN exercises e ON e.id = a.exercise_id WHERE a.student_id = $1 AND a.adaptive_result IS NOT NULL
          GROUP BY 1 ORDER BY 1`, [id])).rows) practiceByConnective.push({ pseudonym: p, ...r });
      if (withIdentities) {
        const who = (await client.query(`SELECT ${hasCodeColumn ? 'participant_code' : 'NULL::text'} AS code,
            ${hasConsentTable ? `(SELECT document_version FROM research_acknowledgments WHERE student_id = $1 AND research_consent ORDER BY accepted_at DESC LIMIT 1)` : 'NULL::text'} AS consent
          FROM students WHERE id = $1`, [id])).rows[0];
        identities.push({ pseudonym: p, participantCode: who?.code ?? null, consent: Boolean(who?.consent), consentVersion: who?.consent ?? null, testAccount });
      }
      students.push({ pseudonym: p, practiceAttempts: history.length, episodesOpened: metrics.length,
        episodesResolved: metrics.filter(m => m.status === 'resolved').length,
        pretestCorrect: score('pretest').correct, pretestTotal: score('pretest').total,
        posttestCorrect: score('posttest').correct, posttestTotal: score('posttest').total, ...sessionColumns(sessions),
        distinctExercises, testAccount });
      for (const m of metrics) episodes.push({ pseudonym: p, ...m });
    }
    await client.query('ROLLBACK');
    return { students, episodes, testItems, ctaResponses, violations, timings, testFlags, testViolations, mastery, practiceByConnective,
      ...(withIdentities ? { identities } : {}), summary: {
      testAccounts: { listed: testSet.size, matched: testAccountsMatched, emailPrefix: TEST_EMAIL_PREFIX, byEmailPrefix: testAccountsByPrefix },
      timingTable: hasTimingTable,
      generatedAt: new Date().toISOString(),
      cohort: allAccounts ? 'ALL ACCOUNTS (ADMIN DASHBOARD)' : includeAllStudents ? 'ALL STUDENTS (TESTING ONLY, NOT FOR RESEARCH USE)' : 'students with recorded research consent',
      adminAccountsExcluded: hasAdminTable,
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
