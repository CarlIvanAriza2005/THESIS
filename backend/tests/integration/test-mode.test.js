import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {PGlite} from '@electric-sql/pglite';
import {createApp} from '../../src/app.js';
import {createRepositories} from '../../src/persistence/repositories.js';
import {createJwtAuth} from '../../src/security/jwt.js';
import {migrate} from '../../src/persistence/migrate.js';
import {createAssessmentService} from '../../src/application/services/assessment.service.js';

const student='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
const ids=['20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002'];
let db,pool,server,base,token,otherToken,session,priorAttempt,baseline,aiCalls=0;
const response=finalValue=>({finalValue,intermediateValues:[]});
async function request(path,body,who=token){const result=await fetch(`${base}/api/v1${path}`,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${who}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:result.status,body:await result.json()};}
async function snapshot(){return {
  attempts:(await pool.query('SELECT * FROM attempts ORDER BY id')).rows,
  progress:(await pool.query('SELECT * FROM student_connective_progress ORDER BY student_id,connective_type')).rows,
  feedback:(await pool.query('SELECT * FROM feedback_request_logs ORDER BY id')).rows,
};}
before(async()=>{
  db=new PGlite();pool={async query(sql,params){return params?db.query(sql,params):(await db.exec(sql)).at(-1);},async connect(){return {query:pool.query,release(){}};}};
  await migrate(pool);
  for(const id of [student,other])await pool.query('INSERT INTO students(id) VALUES($1)',[id]);
  for(const [i,formula] of ['¬p','p -> q'].entries())await pool.query(`INSERT INTO exercises(id,version,formula,variable_assignment,correct_value,target_connective)
    VALUES($1,'fixture-v1',$2,$3,false,$4)`,[ids[i],formula,JSON.stringify(i?{p:true,q:false}:{p:true}),i?'implication':'negation']);
  const items=[{exerciseId:ids[1],version:'fixture-v1',formula:'p -> q',variableAssignment:{p:true,q:false}},
    {exerciseId:ids[0],version:'fixture-v1',formula:'¬p',variableAssignment:{p:true}}];
  for(const kind of ['pretest','posttest'])await pool.query('INSERT INTO test_sets(id,kind,items) VALUES($1,$2,$3)',[`${kind}-v1`,kind,JSON.stringify(items)]);
  const repositories=createRepositories(pool);
  priorAttempt=await createAssessmentService(repositories).submit({studentId:student,exerciseId:ids[0],response:response('true')});
  baseline=await snapshot();
  const tokens=createJwtAuth({secret:'test-mode-only-secret-with-more-than-32-bytes'});token=tokens.issue(student);otherToken=tokens.issue(other);
  server=createApp({...repositories,authenticate:tokens.authenticate,feedbackProvider:{async generateFeedbackExplanation(){aiCalls++;throw new Error('AI must not run for a test');}}}).listen(0,'127.0.0.1');
  await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));if(db)await db.close();});

test('start returns fixed ordering and only student-safe fields, and resumes idempotently',async()=>{
  const started=await request('/tests/sessions',{testSetId:'pretest-v1'});assert.equal(started.status,200);session=started.body;
  assert.deepEqual(session.exercises.map(e=>e.exerciseId),[ids[1],ids[0]]);
  for(const item of session.exercises)assert.deepEqual(Object.keys(item).sort(),['exerciseId','formula','english','variableAssignment','intermediateSteps'].sort());
  // The English reading carries no answer: no truth value, only the formula in words.
  for(const item of session.exercises)assert.doesNotMatch(item.english,/\b(true|false)\b/);
  assert.equal(session.kind,'pretest');assert.equal(session.status,'in-progress');
  assert.equal((await request('/tests/sessions',{testSetId:'pretest-v1'})).body.sessionId,session.sessionId);
  assert.equal((await request('/tests/sessions',{testSetId:'posttest-v1'})).status,409);
});
test('results locked, other students denied, practice/AI endpoints blocked without provider calls',async()=>{
  assert.equal((await request(`/tests/sessions/${session.sessionId}/results`)).status,409);
  assert.equal((await request(`/tests/sessions/${session.sessionId}`,undefined,otherToken)).status,404);
  assert.equal((await request(`/attempts/${priorAttempt.attemptId}/explanation`,{})).status,409);
  assert.equal((await request(`/attempts/${priorAttempt.attemptId}/diagnostics`)).status,409);
  assert.equal((await request(`/exercises/${ids[0]}/attempts`,{response:response('false')})).status,409);
  assert.equal(aiCalls,0);assert.deepEqual(await snapshot(),baseline);
});
test('incomplete, duplicated, reordered, unscorable and forged payloads write no test answers',async()=>{
  for(const answers of [[],[{exerciseId:ids[1],response:response('false')}],
    [{exerciseId:ids[0],response:response('false')},{exerciseId:ids[1],response:response('false')}],
    [{exerciseId:ids[1],response:response('false')},{exerciseId:ids[1],response:response('false')}],
    [{exerciseId:ids[1],response:response(null)},{exerciseId:ids[0],response:response('false')}],
    [{exerciseId:ids[1],response:{...response('false'),isCorrect:true}},{exerciseId:ids[0],response:response('false')}],
  ])assert.equal((await request(`/tests/sessions/${session.sessionId}/submit`,{answers})).status,400);
  assert.equal((await pool.query('SELECT * FROM test_responses')).rows.length,0);
  assert.equal((await request(`/tests/sessions/${session.sessionId}/results`)).status,409);
});
test('bulk submission stores diagnostics as test data and does not alter practice state',async()=>{
  const submitted=await request(`/tests/sessions/${session.sessionId}/submit`,{answers:[
    {exerciseId:ids[1],response:response('false')},{exerciseId:ids[0],response:response('true')},
  ]});assert.equal(submitted.status,200);
  assert.deepEqual(Object.keys(submitted.body).sort(),['sessionId','status','resultsUrl'].sort());
  const stored=(await pool.query('SELECT * FROM test_responses ORDER BY position')).rows;
  assert.equal(stored.length,2);assert.equal(stored[0].diagnostic.isCorrect,true);
  assert.equal(stored[1].diagnostic.violations[0].violationIdentifier,'NEG_TRUE_NOT_INVERTED');
  assert.deepEqual(await snapshot(),baseline);assert.equal(aiCalls,0);
});
test('completion unlocks only final score, rejects resubmission, and keeps diagnostics out of practice endpoints',async()=>{
  const result=await request(`/tests/sessions/${session.sessionId}/results`);assert.equal(result.status,200);
  assert.equal(result.body.correct,1);assert.equal(result.body.total,2);assert.equal(result.body.kind,'pretest');
  assert.equal(Object.hasOwn(result.body,'violations'),false);
  assert.equal((await request(`/tests/sessions/${session.sessionId}/results`,undefined,otherToken)).status,404);
  assert.equal((await request(`/tests/sessions/${session.sessionId}/submit`,{answers:[]})).status,409);
  assert.equal((await request(`/attempts/${session.sessionId}/explanation`,{})).status,404);
  assert.equal(aiCalls,0);
});
test('posttest remains separate and follows the identical fixed list',async()=>{
  const started=await request('/tests/sessions',{testSetId:'posttest-v1'});assert.equal(started.body.kind,'posttest');
  const id=started.body.sessionId;
  assert.equal((await request(`/tests/sessions/${id}/submit`,{answers:[{exerciseId:ids[1],response:response('false')},{exerciseId:ids[0],response:response('false')}]})).status,200);
  assert.equal((await request(`/tests/sessions/${id}/results`)).body.correct,2);
  assert.deepEqual(await snapshot(),baseline);assert.equal(aiCalls,0);
});
