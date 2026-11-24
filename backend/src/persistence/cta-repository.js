import {randomUUID} from 'node:crypto';
import {ApplicationError} from '../application/errors.js';
import {taskTotal,summarizeCTA} from '../domain/cta/rubric.js';
import {RESEARCH_REVIEW_STATUSES} from '../domain/cta/review-status.js';
const fail=(status,code,message)=>{throw new ApplicationError(status,code,message);};
const uuid=id=>typeof id==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function createCTARepository(pool){
 async function researcher(id){if(!(await pool.query('SELECT 1 FROM researcher_accounts WHERE account_id=$1',[id])).rows.length)fail(403,'RESEARCHER_REQUIRED','Researcher access required.');}
 async function eligible(client,id,studentId){
  if(!uuid(id))fail(400,'INVALID_REQUEST','Invalid posttest session ID.');
  const row=(await client.query('SELECT * FROM test_sessions WHERE id=$1 AND student_id=$2',[id,studentId])).rows[0];
  if(!row)fail(404,'NOT_FOUND','Posttest not found.');
  if(row.kind!=='posttest'||!row.submitted_at)fail(409,'POSTTEST_REQUIRED','Complete your posttest before the CTA.');
 }
 async function transaction(work){const c=await pool.connect();try{await c.query('BEGIN');const value=await work(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');if(e.code==='23505')fail(409,'ALREADY_RECORDED','This submission or rating is already recorded.');throw e;}finally{c.release();}}
 const scoreRow=r=>({logicalAccuracy:r.logical_accuracy,reasoningExplanation:r.reasoning_explanation,connectiveApplication:r.connective_application,transferToCodeContext:r.transfer_to_code_context});
 return {
  researcher,
  // Whether this student has submitted CTA tasks (dashboard step tracker). A yes/no only.
  async hasSubmission(studentId){return (await pool.query('SELECT 1 FROM cta_submissions WHERE student_id=$1 LIMIT 1',[studentId])).rows.length>0;},
  async studentView(studentId,posttestId){
   await eligible(pool,posttestId,studentId);
   const submitted=(await pool.query('SELECT id,submitted_at FROM cta_submissions WHERE posttest_session_id=$1 AND student_id=$2',[posttestId,studentId])).rows[0];
   if(submitted)return {status:'submitted',submissionId:submitted.id,submittedAt:submitted.submitted_at};
   const instruments=(await pool.query(`SELECT id,tasks,rubric_version AS "rubricVersion",review_status AS "reviewStatus",pilot_enabled AS "pilotEnabled" FROM cta_instruments WHERE review_status=ANY($1) OR pilot_enabled ORDER BY created_at,id`,[RESEARCH_REVIEW_STATUSES])).rows;
   return {status:instruments.length?'available':'content-pending',instruments};
  },
  async submit(studentId,body){
   if(!exact(body,['posttestSessionId','instrumentId','responses'])||typeof body.instrumentId!=='string'||!Array.isArray(body.responses)||body.responses.length!==3||body.responses.some((r,i)=>!exact(r,['taskType','text'])||r.taskType!==i+1||typeof r.text!=='string'||!r.text.trim()||r.text.length>20000))fail(400,'INVALID_REQUEST','Supply the instrument, posttest session and full text responses for types 1, 2 and 3.');
   return transaction(async c=>{
    await c.query('SELECT id FROM students WHERE id=$1 FOR UPDATE',[studentId]);await eligible(c,body.posttestSessionId,studentId);
    if((await c.query('SELECT id FROM test_sessions WHERE student_id=$1 AND submitted_at IS NULL',[studentId])).rows.length)fail(409,'TEST_ACTIVE','Finish your active test first.');
    // Adviser- or expert-approved instruments are research instruments; pending ones only when pilot-enabled.
    // The submission records the instrument's status, so research and pilot data stay distinguishable.
    const instrument=(await c.query("SELECT review_status FROM cta_instruments WHERE id=$1 AND (review_status=ANY($2) OR pilot_enabled)",[body.instrumentId,RESEARCH_REVIEW_STATUSES])).rows[0];
    if(!instrument)fail(404,'CONTENT_PENDING','Available CTA instrument not found.');
    const id=randomUUID();const saved=(await c.query('INSERT INTO cta_submissions(id,student_id,posttest_session_id,instrument_id,instrument_review_status) VALUES($1,$2,$3,$4,$5) RETURNING submitted_at',[id,studentId,body.posttestSessionId,body.instrumentId,instrument.review_status])).rows[0];
    for(const r of body.responses)await c.query('INSERT INTO cta_responses(id,submission_id,task_type,response_text) VALUES($1,$2,$3,$4)',[randomUUID(),id,r.taskType,r.text]);
    return {submissionId:id,status:'submitted',submittedAt:saved.submitted_at};
   });
  },
  async queue(rater){await researcher(rater);return {submissions:(await pool.query('SELECT id,instrument_id AS "instrumentId",instrument_review_status AS "reviewStatus",submitted_at AS "submittedAt" FROM cta_submissions ORDER BY submitted_at,id')).rows};},
  async detail(rater,id){
   await researcher(rater);if(!uuid(id))fail(400,'INVALID_REQUEST','Invalid submission ID.');
   const row=(await pool.query('SELECT s.id,s.submitted_at,s.instrument_review_status,i.tasks,i.rubric_version,i.rubric_descriptors FROM cta_submissions s JOIN cta_instruments i ON i.id=s.instrument_id WHERE s.id=$1',[id])).rows[0];if(!row)fail(404,'NOT_FOUND','Submission not found.');
   const responses=(await pool.query('SELECT id,task_type AS "taskType",response_text AS text FROM cta_responses WHERE submission_id=$1 ORDER BY task_type',[id])).rows;
   const ratings=(await pool.query('SELECT r.*,p.task_type FROM cta_ratings r JOIN cta_responses p ON p.id=r.response_id WHERE p.submission_id=$1 AND r.rater_id=$2',[id,rater])).rows.map(r=>({responseId:r.response_id,taskType:r.task_type,scores:scoreRow(r),evidence:r.evidence,ratedAt:r.rated_at,taskTotal:taskTotal(scoreRow(r))}));
   return {submissionId:id,reviewStatus:row.instrument_review_status,submittedAt:row.submitted_at,tasks:row.tasks,rubricVersion:row.rubric_version,rubricDescriptors:row.rubric_descriptors,responses,ratings,summary:summarizeCTA(ratings)};
  },
  async rate(rater,responseId,body){
   await researcher(rater);if(!uuid(responseId)||!exact(body,['scores','evidence'])||typeof body.evidence!=='string'||!body.evidence.trim()||body.evidence.length>10000)fail(400,'INVALID_REQUEST','Supply scores and rating evidence.');
   let total;try{total=taskTotal(body.scores);}catch(e){fail(400,'INVALID_REQUEST',e.message);}
   return transaction(async c=>{
    const row=(await c.query('SELECT p.id,s.student_id FROM cta_responses p JOIN cta_submissions s ON s.id=p.submission_id WHERE p.id=$1',[responseId])).rows[0];if(!row)fail(404,'NOT_FOUND','Response not found.');if(row.student_id===rater)fail(403,'SELF_RATING','You cannot rate your own response.');
    const s=body.scores;const result=(await c.query('INSERT INTO cta_ratings(id,response_id,rater_id,logical_accuracy,reasoning_explanation,connective_application,transfer_to_code_context,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING rated_at',[randomUUID(),responseId,rater,s.logicalAccuracy,s.reasoningExplanation,s.connectiveApplication,s.transferToCodeContext,body.evidence])).rows[0];return {responseId,taskTotal:total,maximum:16,ratedAt:result.rated_at};
   });
  }
 };
}
