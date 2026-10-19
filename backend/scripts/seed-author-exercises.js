import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createPool} from '../src/persistence/pool.js';
import {parseFormula} from '../src/domain/logic/formula-parser.js';
import {evaluateFormula} from '../src/domain/logic/truth-evaluator.js';
import {classifyDifficulty} from '../src/domain/rule-engine/difficulty-classifier.js';
import {validateExerciseCandidate} from '../src/domain/logic/exercise-candidate-validator.js';
import {createRepositories} from '../src/persistence/repositories.js';
import {CONNECTIVES} from '../src/domain/logic/formula.js';
const dir=new URL('../../docs/author-exercises-28/',import.meta.url);
const input=JSON.parse(readFileSync(new URL('input.json',dir),'utf8'));
const results=input.map(row=>{
 const mismatches=[];let computedCorrectValue,actualDifficulty,actualConnective;
 try{
  const ast=parseFormula(row.formula);
  computedCorrectValue=evaluateFormula(ast,row.variableAssignment).correctValue;
  actualDifficulty=classifyDifficulty(ast).level;actualConnective=ast.type;
  if(computedCorrectValue!==row.claimedCorrectValue)mismatches.push(`Answer: claimed ${row.claimedCorrectValue}, computed ${computedCorrectValue}`);
  if(actualDifficulty!==row.difficulty)mismatches.push(`Level: claimed ${row.difficulty}, computed ${actualDifficulty}`);
  if(actualConnective!==row.connectiveType)mismatches.push(`Target: claimed ${row.connectiveType}, root ${actualConnective}`);
 }catch{mismatches.push('Formula parsing or assignment evaluation failed.');}
 return {...row,computedCorrectValue,actualDifficulty,actualConnective,passed:!mismatches.length,mismatches};
});
writeFileSync(new URL('validation.json',dir),JSON.stringify(results,null,2));
const pool=createPool();const client=await pool.connect();
try{
 await client.query('BEGIN');
 await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
 for(const r of results.filter(r=>r.passed)){
  const h=createHash('sha256').update(`author-exercises-28-v1:${r.row}`).digest('hex');
  r.exerciseId=`${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
  await client.query(`INSERT INTO exercises (id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level)
   VALUES ($1,'author-reviewed-28-v1',$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
   [r.exerciseId,r.formula,JSON.stringify(r.variableAssignment),r.computedCorrectValue,r.connectiveType,r.actualDifficulty]);
  const saved=(await client.query('SELECT * FROM exercises WHERE id=$1',[r.exerciseId])).rows[0];
  assert.equal(saved.version,'author-reviewed-28-v1');assert.equal(saved.formula,r.formula);
  assert.deepEqual(saved.variable_assignment,r.variableAssignment);assert.equal(saved.correct_value,r.computedCorrectValue);
  assert.equal(saved.target_connective,r.connectiveType);assert.equal(saved.difficulty_level,r.actualDifficulty);
 }
 await client.query('COMMIT');
 const stored=await createRepositories(pool).exerciseCatalog.listValidated();
 const coverage=[];
 for(const connectiveType of CONNECTIVES)for(const difficulty of [1,2,3]){
  const eligible=stored.filter(e=>{
   if(e.targetConnective!==connectiveType)return false;
   const checked=validateExerciseCandidate({formula:e.formula,variableAssignment:e.variableAssignment,proposedCorrectValue:e.correctValue},connectiveType,{difficulty});
   return checked.validationStatus==='passed'&&(e.difficultyLevel==null||e.difficultyLevel===checked.evidence.actualDifficulty);
  });coverage.push({connectiveType,difficulty,count:eligible.length});
 }
 const report={reviewStatus:'author-reviewed',expertReviewed:false,results,coverage};
 writeFileSync(new URL('report.json',dir),JSON.stringify(report,null,2));
 console.log(JSON.stringify({passed:results.filter(r=>r.passed).length,failures:results.filter(r=>!r.passed),coverage}));
}catch(error){await client.query('ROLLBACK');throw error;}
finally{client.release();await pool.end();}
