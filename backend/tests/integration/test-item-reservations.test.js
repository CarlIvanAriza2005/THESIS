import {test} from 'node:test';
import { submitPretestFor } from '../fixtures/pretest.js';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {migrate} from '../../src/persistence/migrate.js';
import {createRepositories} from '../../src/persistence/repositories.js';
import {createApp} from '../../src/app.js';
import {parseFormula} from '../../src/domain/logic/formula-parser.js';
test('reserved combination blocks catalog, direct GET/POST, duplicates and stale write; test snapshot still works',async()=>{
 const db=new PGlite(),pool={async query(sql,args){return args?db.query(sql,args):(await db.exec(sql)).at(-1);},async connect(){return {query:pool.query,release(){}};}};
 let server;
 try{
 await migrate(pool);const student=randomUUID(),ids=[randomUUID(),randomUUID(),randomUUID()];
 await pool.query('INSERT INTO students(id) VALUES($1)',[student]); await submitPretestFor(pool,student);
 for(let i=0;i<3;i++)await pool.query(`INSERT INTO exercises(id,version,formula,variable_assignment,correct_value,target_connective) VALUES($1,'v1',$2,$3,$4,'negation')`,[ids[i],i===1?'!(p)':'¬p',JSON.stringify({p:i!==2}),i===2]);
 const repos=createRepositories(pool);
 await pool.query('INSERT INTO reserved_test_items VALUES($1,$2,$3)',[JSON.stringify(parseFormula('¬p')),JSON.stringify({p:true}),'test']);
 server=createApp({...repos,authenticate:(req,res,next)=>{req.auth={studentId:student};next();},feedbackProvider:{}}).listen(0,'127.0.0.1');await once(server,'listening');
 const call=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};};
 assert.deepEqual((await call('/exercises')).body.exercises.map(e=>e.exerciseId),[ids[2]]);
 for(const id of ids.slice(0,2)) {assert.equal((await call(`/exercises/${id}`)).status,404);assert.equal((await call(`/exercises/${id}/attempts`,{response:{finalValue:'false',intermediateValues:[]}})).status,404);}
 await assert.rejects(repos.attempts.save({studentId:student,response:{},diagnostic:{exerciseId:ids[0]}}),e=>e.status===404);
 assert.equal((await pool.query('SELECT * FROM attempts')).rows.length,0);assert.equal((await pool.query('SELECT * FROM student_connective_progress')).rows.length,0);
 assert.equal((await call(`/exercises/${ids[2]}`)).status,200);
 await pool.query('INSERT INTO test_sets VALUES($1,$2,$3,DEFAULT)',['fixture','posttest',JSON.stringify([{exerciseId:ids[0],version:'v1',formula:'¬p',variableAssignment:{p:true}}])]);
 const started=await call('/tests/sessions',{testSetId:'fixture'});assert.equal(started.status,200);assert.equal(started.body.exercises[0].exerciseId,ids[0]);
 }finally{if(server)await new Promise(r=>server.close(r));await db.close();}
});
