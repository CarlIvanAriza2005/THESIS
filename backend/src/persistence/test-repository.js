import { randomUUID } from 'node:crypto';
import { ApplicationError } from '../application/errors.js';

export function createTestRepository(pool) {
  async function transaction(work) {
    const client = await pool.connect();
    try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
    catch(error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  const notFound = () => new ApplicationError(404,'TEST_NOT_FOUND','Test not found.');
  return {
    async feedbackEpoch(studentId) {
      return (await pool.query('SELECT count(*)::int AS epoch FROM test_sessions WHERE student_id=$1', [studentId])).rows[0].epoch;
    },
    async deliverFeedback(studentId, epoch, deliver) {
      return transaction(async client => {
        await client.query('SELECT id FROM students WHERE id=$1 FOR UPDATE', [studentId]);
        const {rows} = await client.query(`SELECT count(*)::int AS epoch,
          count(*) FILTER (WHERE submitted_at IS NULL)::int AS active FROM test_sessions WHERE student_id=$1`, [studentId]);
        if (rows[0].active || rows[0].epoch !== epoch) {
          throw new ApplicationError(409, 'TEST_ACTIVE', 'Practice feedback was discarded because a test started.');
        }
        // HTTP serialization is synchronous under the lock: no check/send gap.
        return deliver();
      });
    },
    // With a student: the post-test stays hidden until that student has submitted a pre-test.
    async list(studentId) {
      const rows = (await pool.query('SELECT id, kind, jsonb_array_length(items) AS count FROM test_sets WHERE retired_at IS NULL ORDER BY id')).rows;
      if (studentId === undefined || await this.pretestSubmitted(studentId)) return rows;
      return rows.filter(row => row.kind !== 'posttest');
    },
    async pretestSubmitted(studentId, client = pool) {
      return (await client.query("SELECT 1 FROM test_sessions WHERE student_id=$1 AND kind='pretest' AND submitted_at IS NOT NULL LIMIT 1",[studentId])).rows.length > 0;
    },
    // Server-side input for the pre-test focus summary (pretest-focus.service.js) only; it holds
    // formulas and diagnostics and is never sent to a client. Latest submitted pre-test.
    async pretestFocusResponses(studentId) {
      const session = (await pool.query(`SELECT id, items FROM test_sessions WHERE student_id=$1 AND kind='pretest' AND submitted_at IS NOT NULL
        ORDER BY submitted_at DESC LIMIT 1`,[studentId])).rows[0];
      if (!session) return null;
      const {rows} = await pool.query('SELECT position, diagnostic FROM test_responses WHERE session_id=$1 ORDER BY position',[session.id]);
      return rows.map(r => ({ formula: session.items[r.position]?.formula ?? null, isCorrect: r.diagnostic?.isCorrect ?? null,
        violations: (r.diagnostic?.violations ?? []).map(v => v.violationIdentifier) }));
    },
    async submittedKinds(studentId) { return (await pool.query('SELECT DISTINCT kind FROM test_sessions WHERE student_id=$1 AND submitted_at IS NOT NULL',[studentId])).rows.map(r=>r.kind); },
    async active(studentId) { return (await pool.query('SELECT id FROM test_sessions WHERE student_id=$1 AND submitted_at IS NULL',[studentId])).rows[0]?.id ?? null; },
    async start(testSetId,studentId) {
      return transaction(async client => {
        // Serializes simultaneous starts for this student, including different sets.
        await client.query('SELECT id FROM students WHERE id=$1 FOR UPDATE',[studentId]);
        const prior = (await client.query('SELECT * FROM test_sessions WHERE student_id=$1 AND test_set_id=$2',[studentId,testSetId])).rows[0];
        if(prior) return prior;
        if((await client.query('SELECT id FROM test_sessions WHERE student_id=$1 AND submitted_at IS NULL',[studentId])).rows.length) {
          throw new ApplicationError(409,'TEST_ACTIVE','Complete your active test first.');
        }
        const set = (await client.query('SELECT * FROM test_sets WHERE id=$1',[testSetId])).rows[0];
        // A retired set stays resumable for sessions already started (above), but no new session may begin.
        if(!set || set.retired_at) throw notFound();
        // The post-test can only begin once this student's pre-test is submitted. When practice ends is the facilitator's call.
        if(set.kind==='posttest' && !(await this.pretestSubmitted(studentId,client))) {
          throw new ApplicationError(409,'PRETEST_REQUIRED','Submit the pre-test before starting the post-test.');
        }
        return (await client.query(`INSERT INTO test_sessions (id,student_id,test_set_id,kind,items)
          VALUES ($1,$2,$3,$4,$5) RETURNING *`,[randomUUID(),studentId,set.id,set.kind,JSON.stringify(set.items)])).rows[0];
      });
    },
    async read(id,studentId) {
      const row = (await pool.query('SELECT * FROM test_sessions WHERE id=$1 AND student_id=$2',[id,studentId])).rows[0];
      if(!row) throw notFound(); return row;
    },
    async submit(id,studentId,evaluate,timing=null) {
      return transaction(async client => {
        const session = (await client.query('SELECT * FROM test_sessions WHERE id=$1 AND student_id=$2 FOR UPDATE',[id,studentId])).rows[0];
        if(!session) throw notFound();
        if(session.submitted_at) throw new ApplicationError(409,'TEST_SUBMITTED','This test has already been submitted.');
        const records = evaluate(session); // Validate/evaluate everything before any write.
        for (const [position,record] of records.entries()) await client.query(`INSERT INTO test_responses
          (session_id,position,exercise_id,response,diagnostic,rule_version) VALUES ($1,$2,$3,$4,$5,$6)`,
          [id,position,record.exerciseId,JSON.stringify(record.response),JSON.stringify(record.diagnostic),'rules-v1']);
        // Optional browser timing (already sanitized): stored for research, never read for scoring.
        // A savepoint keeps a timing failure (e.g. a database without migration 014) from ever
        // blocking the submission: only the timing rows are lost.
        const timed=timing?timing(session):{rows:[]};
        if (timed.rows.length) {
          await client.query('SAVEPOINT test_timing');
          try {
            for (const t of timed.rows) await client.query(`INSERT INTO test_response_timings
              (session_id,position,active_ms,first_answer_ms,answer_changes,timing_version) VALUES ($1,$2,$3,$4,$5,$6)`,
              [id,t.position,t.activeMs,t.firstAnswerMs,t.answerChanges,timed.version]);
            await client.query('RELEASE SAVEPOINT test_timing');
          } catch { await client.query('ROLLBACK TO SAVEPOINT test_timing'); }
        }
        await client.query('UPDATE test_sessions SET submitted_at=clock_timestamp() WHERE id=$1',[id]);
        return {sessionId:id,status:'submitted',resultsUrl:`/api/v1/tests/sessions/${id}/results`};
      });
    },
    async results(id,studentId) {
      const session = await this.read(id,studentId);
      if(!session.submitted_at) throw new ApplicationError(409,'TEST_INCOMPLETE','Results are available only after full submission.');
      const {rows} = await pool.query(`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE (diagnostic->>'isCorrect')::boolean IS TRUE)::int AS correct
        FROM test_responses WHERE session_id=$1`,[id]);
      return {sessionId:id,testSetId:session.test_set_id,kind:session.kind,status:'submitted',
        correct:rows[0].correct,total:rows[0].total,submittedAt:new Date(session.submitted_at).toISOString()};
    },
  };
}
