import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {PGlite} from '@electric-sql/pglite';
import {createApp} from '../../src/app.js';
import {createRepositories} from '../../src/persistence/repositories.js';
import {createJwtAuth} from '../../src/security/jwt.js';
import {migrate} from '../../src/persistence/migrate.js';
import {collectRemediationExport} from '../../src/analysis/remediation-export.js';

// Carry-over to a newer test version (author decision 2026-11-29, adviser-approved; migration 017):
// a student who took the old version keeps the answers to the questions both versions share and
// answers only the new ones; the copied answers are marked and exported as carried. The pre-test is
// taken once (author decision 2026-11-29): no newer pre-test is offered or started afterwards.
const student='30000000-0000-4000-8000-000000000001',fresh='30000000-0000-4000-8000-000000000002';
const ex=n=>`40000000-0000-4000-8000-00000000000${n}`;
const item=(n,formula,variableAssignment)=>({exerciseId:ex(n),version:'carry-fixture',formula,variableAssignment});
// Old version: items 1-3. New version: items 1, 2, 4, 5 (shares 1 and 2, drops 3).
const ITEMS={1:item(1,'¬p',{p:true}),2:item(2,'p ∧ q',{p:true,q:false}),3:item(3,'p ∨ q',{p:false,q:false}),4:item(4,'p → q',{p:true,q:false}),5:item(5,'p ↔ q',{p:true,q:true})};
let db,pool,server,base,tokens;
async function request(path,body,who=student){const r=await fetch(`${base}/api/v1${path}`,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${tokens.issue(who)}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};}
const answer=(e,finalValue)=>({exerciseId:e.exerciseId,response:{finalValue,intermediateValues:e.intermediateSteps.map(s=>({operationPath:s.operationPath,value:'true'}))}});

before(async()=>{
  db=new PGlite();pool={async query(sql,params){return params?db.query(sql,params):(await db.exec(sql)).at(-1);},async connect(){return {query:pool.query,release(){}};}};
  await migrate(pool);
  for(const id of [student,fresh])await pool.query('INSERT INTO students(id) VALUES($1)',[id]);
  for(const i of Object.values(ITEMS))await pool.query(`INSERT INTO exercises(id,version,formula,variable_assignment,correct_value,target_connective)
    VALUES($1,'carry-fixture',$2,$3,false,'negation')`,[i.exerciseId,i.formula,JSON.stringify(i.variableAssignment)]);
  const oldForm=JSON.stringify([ITEMS[1],ITEMS[2],ITEMS[3]]),newForm=JSON.stringify([ITEMS[1],ITEMS[4],ITEMS[2],ITEMS[5]]);
  await pool.query("INSERT INTO test_sets(id,kind,items) VALUES('pretest-v5','pretest',$1),('posttest-v5','posttest',$1),('pretest-v6','pretest',$2),('posttest-v6','posttest',$2)",[oldForm,newForm]);
  tokens=createJwtAuth({secret:'carry-over-test-secret-with-more-than-32-bytes'});
  server=createApp({...createRepositories(pool),authenticate:tokens.authenticate,feedbackProvider:{async generateFeedbackExplanation(){throw new Error('no AI in tests');}}}).listen(0,'127.0.0.1');
  await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.close();});

test('the newer version keeps the shared answers, asks only the new questions, and marks the copies',async()=>{
  const pre=(await request('/tests/sessions',{testSetId:'pretest-v5'})).body;
  assert.equal((await request(`/tests/sessions/${pre.sessionId}/submit`,{answers:pre.exercises.map(e=>answer(e,'false'))})).status,200);
  // Old version: ¬p (p true) -> false is correct; p ∧ q -> 'true' is wrong; p ∨ q -> false is correct.
  const old=(await request('/tests/sessions',{testSetId:'posttest-v5'})).body;
  assert.equal(old.carriedCount,0);
  assert.equal((await request(`/tests/sessions/${old.sessionId}/submit`,{answers:[answer(old.exercises[0],'false'),answer(old.exercises[1],'true'),answer(old.exercises[2],'false')]})).status,200);

  // The newer pre-test is neither offered nor startable; the newer post-test is.
  const list=(await request('/tests/sets')).body.testSets.map(t=>t.id);
  assert.ok(!list.includes('pretest-v6') && list.includes('pretest-v5') && list.includes('posttest-v6'), list.join(','));
  const refused=await request('/tests/sessions',{testSetId:'pretest-v6'});
  assert.deepEqual([refused.status,refused.body.error.code],[409,'PRETEST_DONE']);
  const next=(await request('/tests/sessions',{testSetId:'posttest-v6'})).body;
  assert.equal(next.carriedCount,2);
  assert.deepEqual(next.exercises.map(e=>Boolean(e.carried)),[true,false,true,false]);
  // Answers for every question are refused: only the two new ones are asked.
  assert.equal((await request(`/tests/sessions/${next.sessionId}/submit`,{answers:next.exercises.map(e=>answer(e,'false'))})).status,400);
  const open=next.exercises.filter(e=>!e.carried);
  const submitted=await request(`/tests/sessions/${next.sessionId}/submit`,{answers:[answer(open[0],'false'),answer(open[1],'true')],
    timing:[{position:1,activeMs:9000,firstAnswerMs:4000,answerChanges:0},{position:3,activeMs:8000,firstAnswerMs:3000,answerChanges:0}]});
  assert.equal(submitted.status,200);

  const rows=(await pool.query('SELECT position,exercise_id,response,diagnostic,carried_from_session FROM test_responses WHERE session_id=$1 ORDER BY position',[next.sessionId])).rows;
  assert.deepEqual(rows.map(r=>r.exercise_id),[ex(1),ex(4),ex(2),ex(5)]);
  assert.deepEqual(rows.map(r=>r.carried_from_session),[old.sessionId,null,old.sessionId,null]);
  const oldRows=(await pool.query('SELECT position,response,diagnostic FROM test_responses WHERE session_id=$1 ORDER BY position',[old.sessionId])).rows;
  assert.deepEqual([rows[0].response,rows[0].diagnostic],[oldRows[0].response,oldRows[0].diagnostic],'¬p copied unchanged');
  assert.deepEqual([rows[2].response,rows[2].diagnostic],[oldRows[1].response,oldRows[1].diagnostic],'p ∧ q copied unchanged, still wrong');
  // Score over the full new test: ¬p right (carried), p → q right, p ∧ q wrong (carried), p ↔ q right.
  const results=(await request(`/tests/sessions/${submitted.body.sessionId}/results`)).body;
  assert.deepEqual([results.correct,results.total],[3,4]);
  // Timing only for the questions asked in this session, at their positions in the full test.
  assert.deepEqual((await pool.query('SELECT position FROM test_response_timings WHERE session_id=$1 ORDER BY position',[next.sessionId])).rows.map(r=>r.position),[1,3]);
  // The old session is untouched.
  assert.equal(oldRows.length,3);

  const exported=await collectRemediationExport(pool,{pseudonymKey:'carry-key',allAccounts:true});
  const v6=exported.testItems.filter(r=>r.testSetId==='posttest-v6');
  assert.deepEqual(v6.map(r=>r.carried),[true,false,true,false]);
});

test('a student without an earlier version answers every question',async()=>{
  for(const id of ['pretest-v6','posttest-v6']){
    const s=(await request('/tests/sessions',{testSetId:id},fresh)).body;
    assert.equal(s.carriedCount,0,id);
    assert.ok(s.exercises.every(e=>!e.carried));
    assert.equal((await request(`/tests/sessions/${s.sessionId}/submit`,{answers:s.exercises.map(e=>answer(e,'false'))},fresh)).status,200);
  }
  // Their own pre-test stays listed (to see results); no other pre-test is.
  const list=(await request('/tests/sets',undefined,fresh)).body.testSets.map(t=>t.id);
  assert.ok(list.includes('pretest-v6') && !list.includes('pretest-v5'), list.join(','));
});
