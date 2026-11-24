import {randomUUID} from 'node:crypto';
import {ApplicationError} from '../application/errors.js';
import {OFFERED_REVIEW_STATUSES} from '../domain/cta/review-status.js';
import {questionsInOrder,shuffleOptions,studentView,scoreAnswers} from '../domain/cta/ordered-choice.js';

// The CTA as ordered multiple choice (author decision 2026-11-25). A student who has submitted
// the post-test starts one attempt on the active instrument (the newest unretired ordered-choice
// instrument with an offered review status). Options are shuffled per student and the order is
// stored. Questions are answered one at a time, in order; an answered question is locked. On
// submit the attempt is scored from the chosen options' levels with the existing rubric code.
// No rater step: the open-response tables (cta_submissions, cta_responses, cta_ratings) are
// kept unchanged and readable, but the active flow does not use them.
const fail=(status,code,message)=>{throw new ApplicationError(status,code,message);};
const uuid=id=>typeof id==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const exactKeys=(o,required,optional=[])=>o&&typeof o==='object'&&!Array.isArray(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
// Seconds on a question (browser-recorded, research only): kept when plausible, else null. Never rejects.
const cleanSeconds=v=>(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=86400?Math.round(v*10)/10:null);

export function createCTARepository(pool,{random=Math.random}={}){
 async function eligible(client,id,studentId){
  if(!uuid(id))fail(400,'INVALID_REQUEST','Invalid posttest session ID.');
  const row=(await client.query('SELECT * FROM test_sessions WHERE id=$1 AND student_id=$2',[id,studentId])).rows[0];
  if(!row)fail(404,'NOT_FOUND','Posttest not found.');
  if(row.kind!=='posttest'||!row.submitted_at)fail(409,'POSTTEST_REQUIRED','Complete your posttest before the CTA.');
 }
 async function transaction(work){const c=await pool.connect();try{await c.query('BEGIN');const value=await work(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');if(e.code==='23505')fail(409,'ANSWER_LOCKED','This answer is already recorded and cannot be changed.');throw e;}finally{c.release();}}
 const activeInstrument=async client=>(await client.query(`SELECT id,content,review_status AS "reviewStatus" FROM cta_instruments
   WHERE format='ordered-choice' AND retired_at IS NULL AND review_status=ANY($1) ORDER BY created_at DESC,id DESC LIMIT 1`,[OFFERED_REVIEW_STATUSES])).rows[0]??null;
 async function ownedAttempt(client,studentId,attemptId,lock=false){
  if(!uuid(attemptId))fail(400,'INVALID_REQUEST','Invalid CTA attempt ID.');
  const row=(await client.query(`SELECT a.*,i.content FROM cta_choice_attempts a JOIN cta_instruments i ON i.id=a.instrument_id
    WHERE a.id=$1 AND a.student_id=$2${lock?' FOR UPDATE OF a':''}`,[attemptId,studentId])).rows[0];
  if(!row)fail(404,'NOT_FOUND','CTA attempt not found.');
  return row;
 }
 const answeredCount=async(client,attemptId)=>(await client.query('SELECT count(*)::int AS n FROM cta_choice_answers WHERE attempt_id=$1',[attemptId])).rows[0].n;
 async function view(client,attempt){
  if(attempt.submitted_at)return {status:'submitted',attemptId:attempt.id,submittedAt:attempt.submitted_at};
  const answered=await answeredCount(client,attempt.id);
  return {status:'in-progress',attemptId:attempt.id,instrumentId:attempt.instrument_id,answered,total:questionsInOrder(attempt.content).length,
   ...studentView(attempt.content,attempt.option_orders)};
 }
 return {
  // Whether this student has submitted the CTA (dashboard step tracker): either format.
  async hasSubmission(studentId){return (await pool.query(`SELECT 1 FROM cta_choice_attempts WHERE student_id=$1 AND submitted_at IS NOT NULL
   UNION ALL SELECT 1 FROM cta_submissions WHERE student_id=$1 LIMIT 1`,[studentId])).rows.length>0;},
  async studentView(studentId,posttestId){
   await eligible(pool,posttestId,studentId);
   const attempt=(await pool.query(`SELECT a.*,i.content FROM cta_choice_attempts a JOIN cta_instruments i ON i.id=a.instrument_id
     WHERE a.posttest_session_id=$1 AND a.student_id=$2`,[posttestId,studentId])).rows[0];
   if(attempt)return view(pool,attempt);
   const legacy=(await pool.query('SELECT id,submitted_at FROM cta_submissions WHERE posttest_session_id=$1 AND student_id=$2',[posttestId,studentId])).rows[0];
   if(legacy)return {status:'submitted',submittedAt:legacy.submitted_at};
   const instrument=await activeInstrument(pool);
   return instrument?{status:'not-started',instrumentId:instrument.id,questions:questionsInOrder(instrument.content).length}:{status:'content-pending'};
  },
  async start(studentId,body){
   if(!exactKeys(body,['posttestSessionId']))fail(400,'INVALID_REQUEST','Supply the posttest session only.');
   return transaction(async c=>{
    await c.query('SELECT id FROM students WHERE id=$1 FOR UPDATE',[studentId]);await eligible(c,body.posttestSessionId,studentId);
    if((await c.query('SELECT id FROM test_sessions WHERE student_id=$1 AND submitted_at IS NULL',[studentId])).rows.length)fail(409,'TEST_ACTIVE','Finish your active test first.');
    const existing=(await c.query(`SELECT a.*,i.content FROM cta_choice_attempts a JOIN cta_instruments i ON i.id=a.instrument_id
      WHERE a.posttest_session_id=$1 AND a.student_id=$2`,[body.posttestSessionId,studentId])).rows[0];
    if(existing)return view(c,existing);
    if((await c.query('SELECT 1 FROM cta_submissions WHERE posttest_session_id=$1',[body.posttestSessionId])).rows.length)fail(409,'CTA_SUBMITTED','The CTA for this posttest is already submitted.');
    const instrument=await activeInstrument(c);
    if(!instrument)fail(404,'CONTENT_PENDING','No CTA instrument is available.');
    const orders=shuffleOptions(instrument.content,random);
    const row=(await c.query(`INSERT INTO cta_choice_attempts(id,student_id,posttest_session_id,instrument_id,instrument_review_status,option_orders)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,[randomUUID(),studentId,body.posttestSessionId,instrument.id,instrument.reviewStatus,JSON.stringify(orders)])).rows[0];
    return view(c,{...row,content:instrument.content});
   });
  },
  // One answer, for the current question only. Earlier questions are locked; later ones are not open yet.
  async answer(studentId,attemptId,body){
   if(!exactKeys(body,['questionId','optionId'],['seconds'])||typeof body.questionId!=='string'||typeof body.optionId!=='string')fail(400,'INVALID_REQUEST','Supply the question and the chosen option.');
   return transaction(async c=>{
    const attempt=await ownedAttempt(c,studentId,attemptId,true);
    if(attempt.submitted_at)fail(409,'CTA_SUBMITTED','This CTA is already submitted.');
    const questions=questionsInOrder(attempt.content),index=questions.findIndex(q=>q.id===body.questionId);
    if(index<0)fail(400,'INVALID_REQUEST','Unknown question.');
    const answered=await answeredCount(c,attempt.id);
    if(index<answered)fail(409,'ANSWER_LOCKED','This answer is already recorded and cannot be changed.');
    if(index>answered)fail(409,'OUT_OF_ORDER','Answer the questions in order.');
    const question=questions[index],option=question.options.find(o=>o.id===body.optionId);
    if(!option)fail(400,'INVALID_REQUEST','That option does not belong to this question.');
    const position=attempt.option_orders[question.id].indexOf(option.id)+1;
    await c.query(`INSERT INTO cta_choice_answers(attempt_id,question_index,question_id,task_type,criterion,option_id,level,displayed_position,seconds)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[attempt.id,index,question.id,question.taskType,question.criterion,option.id,option.level,position,cleanSeconds(body.seconds)]);
    return {attemptId:attempt.id,answered:answered+1,total:questions.length};
   });
  },
  async submit(studentId,attemptId){
   return transaction(async c=>{
    const attempt=await ownedAttempt(c,studentId,attemptId,true);
    if(attempt.submitted_at)fail(409,'CTA_SUBMITTED','This CTA is already submitted.');
    const rows=(await c.query('SELECT question_id,option_id FROM cta_choice_answers WHERE attempt_id=$1',[attempt.id])).rows;
    if(rows.length!==questionsInOrder(attempt.content).length)fail(409,'CTA_INCOMPLETE','Answer every question before submitting.');
    const score=scoreAnswers(attempt.content,Object.fromEntries(rows.map(r=>[r.question_id,r.option_id])));
    const saved=(await c.query(`UPDATE cta_choice_attempts SET submitted_at=clock_timestamp(),raw_total=$2,task_totals=$3 WHERE id=$1 RETURNING submitted_at`,
     [attempt.id,score.total,JSON.stringify(score.taskTotals)])).rows[0];
    return {attemptId:attempt.id,status:'submitted',submittedAt:saved.submitted_at};
   });
  },
 };
}
