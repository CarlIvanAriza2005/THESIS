import {createCTARepository} from './cta-repository.js';
import { isReservedTestItem } from './test-item-reservations.js';
import { ApplicationError } from '../application/errors.js';
import { randomUUID } from 'node:crypto';
import { MASTERY_EVIDENCE_WINDOW } from '../config/policy-constants.js';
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
    },
    exerciseCatalog: {
      async listValidated() {
        // exercises stores reviewed/rule-validated content, never pending candidates.
        const { rows } = await pool.query(`SELECT id, version, formula, variable_assignment AS "variableAssignment",
          correct_value AS "correctValue", target_connective AS "targetConnective", difficulty_level AS "difficultyLevel"
          FROM exercises ORDER BY created_at, id`);
        const allowed = await Promise.all(rows.map(async row => !(await isReservedTestItem(pool,row))));
        return rows.filter((_row,index) => allowed[index]);
      },
    },
    students: {
      async create({ studentId, email, passwordHash }) {
        await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [studentId, email, passwordHash]);
      },
      async findByEmail(email) {
        const { rows } = await pool.query('SELECT id AS "studentId", password_hash AS "passwordHash" FROM students WHERE email = $1', [email]);
        return rows[0] ?? null;
      },
    },
    exerciseReader: {
      async findById(id) {
        const { rows } = await pool.query('SELECT id, version, formula, variable_assignment AS "variableAssignment", target_connective AS "targetConnective", difficulty_level AS "difficultyLevel" FROM exercises WHERE id = $1', [id]);
        if (!rows[0] || await isReservedTestItem(pool, rows[0])) return null;
        return rows[0];
      },
    },
    attempts: {
      async save({ studentId, response, diagnostic, targetConnective, difficultyLevel, updateProgress }) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('LOCK TABLE reserved_test_items IN SHARE MODE');
          const exercise = (await client.query('SELECT formula, variable_assignment AS "variableAssignment" FROM exercises WHERE id=$1', [diagnostic.exerciseId])).rows[0];
          if (exercise && await isReservedTestItem(client, exercise)) {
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
            // Same latest-five scored window for mastery; violations feed the remediation profile.
            const recent = await client.query(`SELECT a.is_correct AS "isCorrect",
                ARRAY(SELECT DISTINCT v.violation_identifier FROM violation_records v WHERE v.attempt_id=a.id
                  ORDER BY 1) AS "violationIdentifiers"
              FROM attempts a WHERE a.student_id=$1 AND a.target_connective=$2 AND a.is_correct IS NOT NULL
              ORDER BY a.assessment_sequence DESC LIMIT $3`, [studentId, targetConnective, MASTERY_EVIDENCE_WINDOW]);
            // The current attempt has no snapshot yet, so this reads earlier mastery only.
            const mastered = await client.query(`SELECT EXISTS (SELECT 1 FROM attempts WHERE student_id=$1
              AND target_connective=$2 AND is_correct IS NOT NULL
              AND adaptive_result->'mastery'->>'mastered'='true') AS "previouslyMastered"`, [studentId, targetConnective]);
            adaptive = updateProgress({ state, history: recent.rows.reverse(), isRetry,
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
    },
  };
}
