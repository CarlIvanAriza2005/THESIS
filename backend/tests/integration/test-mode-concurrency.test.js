import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {createApp} from '../../src/app.js';
import {createRepositories} from '../../src/persistence/repositories.js';
import {createJwtAuth} from '../../src/security/jwt.js';
import {migrate} from '../../src/persistence/migrate.js';
import {createAssessmentService} from '../../src/application/services/assessment.service.js';
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const pause=()=>({entered:gate(),release:gate()});
const answer={finalValue:'true',intermediateValues:[]};
// Independent PostgreSQL connections, not PGlite's single connection.
test('concurrent practice/test starts and delayed feedback on real PostgreSQL',{skip:!process.env.RUN_PG_RACE_TESTS,timeout:30000},async()=>{
 const schema=`race_${randomUUID().replaceAll('-','')}`,admin=new pg.Pool({connectionString:process.env.DATABASE_URL});
 let pool,server,readGate,writeGate,aiGate;
 try {
  await admin.query(`CREATE SCHEMA ${schema}`);
  pool=new pg.Pool({connectionString:process.env.DATABASE_URL,options:`-c search_path=${schema}`,max:10});await migrate(pool);
  const repos=createRepositories(pool),student=randomUUID(),exercise=randomUUID();
  await pool.query('INSERT INTO students(id) VALUES($1)',[student]);
  await pool.query(`INSERT INTO exercises(id,version,formula,variable_assignment,correct_value,target_connective) VALUES($1,'v1','¬p','{"p":true}',false,'negation')`,[exercise]);
  await pool.query(`INSERT INTO test_sets(id,kind,items) VALUES('pretest-v1','pretest',$1)`,[JSON.stringify([{exerciseId:exercise,version:'v1',formula:'¬p',variableAssignment:{p:true}}])]);
  const prior=await createAssessmentService(repos).submit({studentId:student,exerciseId:exercise,response:answer});
  const wrapped={query:pool.query.bind(pool),async connect(){const c=await pool.connect();return {release:()=>c.release(),async query(sql,args){const result=await c.query(sql,args);if(writeGate&&sql.startsWith('UPDATE attempts SET adaptive_result')){writeGate.entered.resolve();await writeGate.release.promise;}return result;}};}};
  let aiCalls=0;const tokens=createJwtAuth({secret:'concurrency-test-secret-more-than-32-bytes'});
  server=createApp({...repos,attempts:createRepositories(wrapped).attempts,authenticate:tokens.authenticate,
   exerciseReader:{async findById(id){if(readGate){readGate.entered.resolve();await readGate.release.promise;}return repos.exerciseReader.findById(id);}},
   feedbackProvider:{async generateFeedbackExplanation(){aiCalls++;aiGate.entered.resolve();await aiGate.release.promise;return {explanation:'Teaching content must not escape.'};}}
  }).listen(0,'127.0.0.1');await once(server,'listening');
  const request=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`,{method:'POST',headers:{Authorization:`Bearer ${tokens.issue(student)}`,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  const snapshot=async()=>({attempts:(await pool.query('SELECT * FROM attempts ORDER BY id')).rows,progress:(await pool.query('SELECT * FROM student_connective_progress')).rows,violations:(await pool.query('SELECT * FROM violation_records ORDER BY id')).rows});
  const start=()=>request('/tests/sessions',{testSetId:'pretest-v1'});
  const practice=()=>request(`/exercises/${exercise}/attempts`,{response:answer});
  const explain=()=>request(`/attempts/${prior.attemptId}/explanation`,{});
  // Test wins after practice passed middleware; entire practice transaction rejects.
  const baseline=await snapshot();readGate=pause();const losing=practice();await readGate.entered.promise;
  assert.equal((await start()).status,200);readGate.release.resolve();assert.equal((await losing).status,409);readGate=null;
  assert.deepEqual(await snapshot(),baseline);await pool.query('DELETE FROM test_sessions');
  // Practice holds the lock with uncommitted writes; observe real SQL lock blocking.
  writeGate=pause();const winning=practice();await writeGate.entered.promise;
  let finished=false;const waiting=start().then(r=>{finished=true;return r;});let blocked=false;
  for(let i=0;i<100;i++){const {rows}=await pool.query(`SELECT 1 FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM students%'`);if(rows.length){blocked=true;break;}await new Promise(r=>setTimeout(r,10));}
  assert.equal(blocked,true);assert.equal(finished,false);assert.equal((await pool.query('SELECT * FROM test_sessions')).rows.length,0);assert.deepEqual(await snapshot(),baseline);
  writeGate.release.resolve();assert.equal((await winning).status,201);writeGate=null;assert.equal((await waiting).status,200);
  const committed=await snapshot();assert.equal(committed.attempts.length,baseline.attempts.length+1);await pool.query('DELETE FROM test_sessions');
  // Delayed provider result is suppressed for both active and completed intervening tests.
  for(const complete of [false,true]){
   aiGate=pause();const pending=explain();await aiGate.entered.promise;const started=await start();assert.equal(started.status,200);
   if(complete)assert.equal((await request(`/tests/sessions/${started.body.sessionId}/submit`,{answers:[{exerciseId:exercise,response:answer}]})).status,200);
   aiGate.release.resolve();const result=await pending;assert.equal(result.status,409);assert.equal(JSON.stringify(result.body).includes('Teaching content'),false);assert.deepEqual(await snapshot(),committed);
   await pool.query('DELETE FROM test_responses');await pool.query('DELETE FROM test_sessions');
  }
  assert.equal(aiCalls,2);
 } finally {
  readGate?.release.resolve();writeGate?.release.resolve();aiGate?.release.resolve();
  if(server)await new Promise(r=>server.close(r));if(pool)await pool.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);await admin.end();
 }
});
