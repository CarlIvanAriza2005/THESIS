import {createCTARepository} from './cta-repository.js';
import { isReservedTestItem, loadReservations, matchesReservation } from './test-item-reservations.js';
import { ApplicationError } from '../application/errors.js';
import { randomUUID } from 'node:crypto';
import { MASTERY_EVIDENCE_WINDOW, MASTERY_MIN_DIFFICULTY } from '../config/policy-constants.js';
import { CONNECTIVES } from '../domain/logic/formula.js';
import { evaluateMastery } from '../domain/rule-engine/mastery-rules.js';
import { createTestRepository } from './test-repository.js';
import { createResearchConsentRepository } from './research-consent-repository.js';

export function createRepositories(pool) {
  return {
    researchConsents: createResearchConsentRepository(pool),
    ctaRepository: createCTARepository(pool),
    testRepository: createTestRepository(pool),
    progressReader: {
      async findForStudent(studentId) {
        // One SQL snapshot: same progress rows and last saved mastery result
        // written atomically by assessment submission. No new scoring policy.
        const { rows } = await pool.query(`SELECT c.connective AS "connectiveType",
          p.current_difficulty AS "currentDifficulty", p.mastery_status AS "masteryStatus",
          (p.student_id IS NOT NULL) AS "hasAttempts", a.adaptive_result->'mastery' AS mastery
          FROM unnest($2::text[]) WITH ORDINALITY AS c(connective, position)
          LEFT JOIN student_connective_progress p ON p.student_id=$1 AND p.connective_type=c.connective
          LEFT JOIN LATERAL (SELECT adaptive_result FROM attempts
            WHERE student_id=$1 AND target_connective=c.connective AND adaptive_result IS NOT NULL
            ORDER BY assessment_sequence DESC LIMIT 1) a ON true
          ORDER BY c.position`, [studentId, CONNECTIVES]);
        return rows.map(row => ({ ...row, masteryStatus: row.masteryStatus ?? 'not-mastered', mastery: row.mastery ?? evaluateMastery([]) }));
      },
    },
    feedbackAudit: {
      async start({ attemptId, violationIdentifier, provider, model, promptVersion, fallbackVersion }) {
        const id = randomUUID();
        await pool.query(`INSERT INTO feedback_request_logs
          (id,attempt_id,violation_identifier,outcome,provider,model,prompt_version,fallback_version)
          VALUES ($1,$2,$3,'pending',$4,$5,$6,$7)`,
        [id, attemptId, violationIdentifier, provider, model, promptVersion, fallbackVersion]);
        return id;
      },
      async complete(id, { outcome, explanation }) {
        await pool.query(`UPDATE feedback_request_logs SET outcome=$2, explanation=$3, completed_at=clock_timestamp() WHERE id=$1`,
          [id, outcome, explanation]);
      },
      // Rates the latest explanation actually delivered for the student's own attempt.
      async rate(attemptId, studentId, rating) {
        const { rows } = await pool.query(`UPDATE feedback_request_logs SET helpfulness=$3, rated_at=clock_timestamp()
          WHERE id = (SELECT f.id FROM feedback_request_logs f JOIN attempts a ON a.id = f.attempt_id
            WHERE f.attempt_id=$1 AND a.student_id=$2 AND f.outcome IN ('generated','fallback') AND f.explanation IS NOT NULL
            ORDER BY f.requested_at DESC, f.id DESC LIMIT 1) RETURNING helpfulness`, [attemptId, studentId, rating]);
        return rows[0]?.helpfulness ?? null;
      },
    },
    exerciseCatalog: {
      async listValidated() {
        // exercises stores reviewed/rule-validated content, never pending candidates.
        const { rows } = await pool.query(`SELECT id, version, formula, variable_assignment AS "variableAssignment",
          correct_value AS "correctValue", target_connective AS "targetConnective", difficulty_level AS "difficultyLevel"
          FROM exercises WHERE retired_at IS NULL ORDER BY created_at, id`);   // retired items are withdrawn from practice
        // Renamed or reordered copies of reserved test items are excluded too.
        const reservations = await loadReservations(pool);
        return rows.filter(row => !matchesReservation(reservations, row));
      },
    },
    students: {
      async create({ studentId, email, passwordHash, fullName = null, schoolSection = null }) {
        await pool.query('INSERT INTO students (id, email, password_hash, full_name, school_section) VALUES ($1, $2, $3, $4, $5)',
          [studentId, email, passwordHash, fullName, schoolSection]);
      },
      // Quick sign-in: the next whole number as participant code. The lock makes simultaneous
      // sign-ins take their numbers one after another (released at the end of the transaction).
      async createNumbered(studentId) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT pg_advisory_xact_lock($1)', [20261203]);
          const { rows } = await client.query(`INSERT INTO students (id, participant_code)
            SELECT $1, (COALESCE(max(participant_code::bigint), 0) + 1)::text FROM students WHERE participant_code ~ '^[0-9]{1,15}$'
            RETURNING participant_code AS code`, [studentId]);
          await client.query('COMMIT');
          return rows[0].code;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally { client.release(); }
      },
      async findProfile(studentId) {
        const { rows } = await pool.query('SELECT email, full_name AS "fullName", school_section AS "schoolSection" FROM students WHERE id = $1', [studentId]);
        return rows[0] ?? null;
      },
      // schoolSection undefined = not sent: the stored value is kept (2026-11-30; the profile page
      // sends only the name, which used to clear the section). null clears it.
      async updateProfile(studentId, { fullName, schoolSection }) {
        await pool.query('UPDATE students SET full_name = $2, school_section = CASE WHEN $4 THEN $3 ELSE school_section END WHERE id = $1',
          [studentId, fullName, schoolSection ?? null, schoolSection !== undefined]);
      },
      async findPasswordHash(studentId) {
        return (await pool.query('SELECT password_hash AS "passwordHash" FROM students WHERE id = $1', [studentId])).rows[0]?.passwordHash ?? null;
      },
      // A new password also signs out every earlier session (token version + 1, migration 018).
      async updatePasswordHash(studentId, passwordHash) {
        await pool.query('UPDATE students SET password_hash = $2, token_version = token_version + 1 WHERE id = $1', [studentId, passwordHash]);
      },
      async findByEmail(email) {
        const { rows } = await pool.query('SELECT id AS "studentId", password_hash AS "passwordHash", token_version AS "tokenVersion" FROM students WHERE email = $1', [email]);
        return rows[0] ?? null;
      },
      // The account's token version, or null when there is no such account.
      async tokenVersion(studentId) {
        return (await pool.query('SELECT token_version AS v FROM students WHERE id = $1', [studentId])).rows[0]?.v ?? null;
      },
      // "Sign out of all devices": every token issued so far stops working.
      async revokeSessions(studentId) {
        await pool.query('UPDATE students SET token_version = token_version + 1 WHERE id = $1', [studentId]);
      },
    },
    exerciseReader: {
      async findById(id) {
        const { rows } = await pool.query('SELECT id, version, formula, variable_assignment AS "variableAssignment", target_connective AS "targetConnective", difficulty_level AS "difficultyLevel", retired_at AS "retiredAt" FROM exercises WHERE id = $1', [id]);
        if (!rows[0] || rows[0].retiredAt || await isReservedTestItem(pool, rows[0])) return null;
        const { retiredAt, ...exercise } = rows[0];
        return exercise;
      },
    },
    attempts: {
      async save({ studentId, response, diagnostic, targetConnective, difficultyLevel, updateProgress }) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('LOCK TABLE reserved_test_items IN SHARE MODE');
          const exercise = (await client.query('SELECT formula, variable_assignment AS "variableAssignment", retired_at AS "retiredAt" FROM exercises WHERE id=$1', [diagnostic.exerciseId])).rows[0];
          // Retired exercises (withdrawn from practice) are refused like reserved test items.
          if (exercise && (exercise.retiredAt || await isReservedTestItem(client, exercise))) {
            throw new ApplicationError(404, 'EXERCISE_NOT_FOUND', 'Exercise not found.');
          }
          // Same student lock as test-session creation; always before connective locks.
          await client.query('SELECT id FROM students WHERE id=$1 FOR UPDATE', [studentId]);
          if ((await client.query('SELECT id FROM test_sessions WHERE student_id=$1 AND submitted_at IS NULL', [studentId])).rows.length) {
            throw new ApplicationError(409, 'TEST_ACTIVE', 'Complete your active test before returning to practice.');
          }
          let state, isRetry;
          if (updateProgress) {
            await client.query(`INSERT INTO student_connective_progress (student_id, connective_type, current_difficulty)
              VALUES ($1,$2,$3) ON CONFLICT (student_id, connective_type) DO NOTHING`, [studentId, targetConnective, difficultyLevel]);
            const locked = await client.query(`SELECT current_difficulty AS "currentDifficulty", consecutive_failures AS "consecutiveFailures"
              FROM student_connective_progress WHERE student_id=$1 AND connective_type=$2 FOR UPDATE`, [studentId, targetConnective]);
            state = locked.rows[0];
            const previous = await client.query(`SELECT is_correct FROM attempts WHERE student_id=$1 AND exercise_id=$2
              AND is_correct IS NOT NULL ORDER BY assessment_sequence DESC LIMIT 1`, [studentId, diagnostic.exerciseId]);
            isRetry = previous.rows[0]?.is_correct === false;
          }
          const { rows } = await client.query(`INSERT INTO attempts
            (id, student_id, exercise_id, submitted_response, response_status, correct_value, is_correct, rule_version)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING submitted_at`, [
            diagnostic.attemptId, studentId, diagnostic.exerciseId, JSON.stringify(response), diagnostic.responseStatus,
            diagnostic.correctValue, diagnostic.isCorrect, diagnostic.ruleVersion,
          ]);
          for (const violation of diagnostic.violations) {
            await client.query('INSERT INTO violation_records (id, attempt_id, violation_identifier, evidence) VALUES ($1,$2,$3,$4)',
              [randomUUID(), diagnostic.attemptId, violation.violationIdentifier, JSON.stringify(violation.evidence)]);
          }
          let adaptive;
          if (updateProgress) {
            await client.query('UPDATE attempts SET target_connective=$2, difficulty_level=$3 WHERE id=$1',
              [diagnostic.attemptId, targetConnective, difficultyLevel]);
            const recent = await client.query(`SELECT a.is_correct AS "isCorrect",
                ARRAY(SELECT DISTINCT v.violation_identifier FROM violation_records v WHERE v.attempt_id=a.id
                  ORDER BY 1) AS "violationIdentifiers"
              FROM attempts a WHERE a.student_id=$1 AND a.target_connective=$2 AND a.is_correct IS NOT NULL
              ORDER BY a.assessment_sequence DESC LIMIT $3`, [studentId, targetConnective, MASTERY_EVIDENCE_WINDOW]);
            const mastered = await client.query(`SELECT EXISTS (SELECT 1 FROM attempts WHERE student_id=$1
              AND target_connective=$2 AND is_correct IS NOT NULL
              AND adaptive_result->'mastery'->>'mastered'='true') AS "previouslyMastered"`, [studentId, targetConnective]);
            const eligible = await client.query(`SELECT is_correct AS "isCorrect", difficulty_level AS "difficultyLevel" FROM attempts
              WHERE student_id=$1 AND target_connective=$2 AND is_correct IS NOT NULL AND difficulty_level >= $3
              ORDER BY assessment_sequence DESC LIMIT $4`, [studentId, targetConnective, MASTERY_MIN_DIFFICULTY, MASTERY_EVIDENCE_WINDOW]);
            adaptive = updateProgress({ state, history: recent.rows.reverse(), masteryHistory: eligible.rows.reverse(), isRetry,
              previouslyMastered: mastered.rows[0].previouslyMastered });
            await client.query(`UPDATE student_connective_progress SET current_difficulty=$3, consecutive_failures=$4,
              mastery_status=$5, updated_at=CURRENT_TIMESTAMP WHERE student_id=$1 AND connective_type=$2`,
            [studentId, targetConnective, adaptive.currentDifficulty, adaptive.consecutiveFailures, adaptive.mastery.status]);
            await client.query('UPDATE attempts SET adaptive_result=$2 WHERE id=$1', [diagnostic.attemptId, JSON.stringify(adaptive)]);
          }
          await client.query('COMMIT');
          return { submittedAt: new Date(rows[0].submitted_at).toISOString(), adaptive };
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally { client.release(); }
      },
      async findDiagnostic(attemptId, studentId) {
        // One snapshot, scoped by authenticated owner, including violation evidence.
        const { rows } = await pool.query(`SELECT a.id AS "attemptId", a.exercise_id AS "exerciseId",
          e.version AS "exerciseVersion", a.response_status AS "responseStatus", a.is_correct AS "isCorrect",
          a.correct_value AS "correctValue", a.rule_version AS "ruleVersion", a.adaptive_result AS adaptive,
          COALESCE((SELECT jsonb_agg(jsonb_build_object('violationIdentifier', v.violation_identifier,
            'evidence', v.evidence) ORDER BY v.created_at, v.id) FROM violation_records v WHERE v.attempt_id = a.id),
            '[]'::jsonb) AS violations
          FROM attempts a JOIN exercises e ON e.id = a.exercise_id WHERE a.id = $1 AND a.student_id = $2`, [attemptId, studentId]);
        if (!rows[0]) return null;
        const { adaptive, ...diagnostic } = rows[0];
        return { ...diagnostic, ...adaptive };
      },
      // Owner-scoped practice history, oldest first, for deriving remediation episodes.
      // Read-only; only attempts that went through practice scoring (adaptive_result set).
      async historyForRemediation(studentId) {
        const { rows } = await pool.query(`SELECT a.id AS "attemptId", a.exercise_id AS "exerciseId", a.submitted_response AS response,
          a.target_connective AS "targetConnective", a.adaptive_result->'remediation'->'profile' AS profile,
          e.formula, e.variable_assignment AS "variableAssignment"
          FROM attempts a JOIN exercises e ON e.id = a.exercise_id
          WHERE a.student_id = $1 AND a.adaptive_result IS NOT NULL ORDER BY a.assessment_sequence`, [studentId]);
        return rows;
      },
      // Owner-scoped recent practice mistakes (with the latest delivered explanation,
      // never regenerated) and remediation events, newest first. Read-only.
      async recentHistory(studentId, limit = 20) {
        const mistakes = (await pool.query(`SELECT a.id AS "attemptId", a.exercise_id AS "exerciseId", a.submitted_at AS "submittedAt",
            a.target_connective AS "targetConnective", a.difficulty_level AS "difficultyLevel",
            a.submitted_response->>'finalValue' AS "studentAnswer", a.correct_value AS "correctValue",
            f.explanation, f.outcome AS "explanationStatus", f.helpfulness
          FROM attempts a LEFT JOIN LATERAL (SELECT explanation, outcome, helpfulness FROM feedback_request_logs
            WHERE attempt_id = a.id AND outcome IN ('generated','fallback') AND explanation IS NOT NULL
            ORDER BY requested_at DESC, id DESC LIMIT 1) f ON true
          WHERE a.student_id = $1 AND a.is_correct = false AND a.adaptive_result IS NOT NULL
          ORDER BY a.assessment_sequence DESC LIMIT $2`, [studentId, limit])).rows;
        const remediation = (await pool.query(`SELECT a.id AS "attemptId", a.submitted_at AS "submittedAt", a.target_connective AS "targetConnective",
            a.adaptive_result->'remediation'->>'action' AS action, a.adaptive_result->'remediation'->'profile'->>'type' AS profile,
            (a.adaptive_result->>'currentDifficulty')::int AS "currentDifficulty"
          FROM attempts a WHERE a.student_id = $1 AND a.adaptive_result->'remediation'->>'action' IN ('assign-practice','drop-difficulty')
          ORDER BY a.assessment_sequence DESC LIMIT $2`, [studentId, limit])).rows;
        return { mistakes, remediation };
      },
    },
  };
}
