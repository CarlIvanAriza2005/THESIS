import {createPool} from '../src/persistence/pool.js';
import {parseFormula} from '../src/domain/logic/formula-parser.js';
import {evaluateFormula} from '../src/domain/logic/truth-evaluator.js';
import {classifyDifficulty} from '../src/domain/rule-engine/difficulty-classifier.js';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const specs=[['¬(p→q)',[true,false],[true,true],1,7],['¬(p∧q)',[true,true],[true,false],6,2],['p∧q',[true,true],[true,false],2,9],['p∧¬q',[true,true],[true,false],7,4],['p∨q',[false,false],[true,false],3,6],['p∨¬q',[false,false],[false,true],8,1],['p→q',[true,false],[false,true],4,10],['¬p→q',[true,false],[false,false],9,5],['p↔q',[true,false],[true,true],5,8],['¬p↔q',[true,false],[true,true],10,3]];
const pool=createPool(),client=await pool.connect();
try{
 await client.query('BEGIN');
 await client.query('LOCK TABLE reserved_test_items IN EXCLUSIVE MODE');
 await client.query('LOCK TABLE exercises IN SHARE ROW EXCLUSIVE MODE');
 assert.equal((await client.query("SELECT id FROM test_sets WHERE id IN ('pretest-v1','posttest-v1')")).rows.length,0,'Sets already exist; refusing overwrite');
 const rows=(await client.query('SELECT * FROM exercises ORDER BY id')).rows;
 const pre=[],post=[],created=[];
 for(const [formula,a,b,prePosition,postPosition] of specs){
  const ast=parseFormula(formula),key=JSON.stringify(ast);assert.equal(classifyDifficulty(ast).level,2);
  assert.ok(rows.some(e=>JSON.stringify(parseFormula(e.formula))===key),'Formula must already exist');
  for(const [values,position,items] of [[a,prePosition,pre],[b,postPosition,post]]){
   const assignment={p:values[0],q:values[1]},correct=evaluateFormula(ast,assignment).correctValue;
   await client.query('INSERT INTO reserved_test_items VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[key,JSON.stringify(assignment),'Approved pretest-v1/posttest-v1 item']);
   let row=rows.find(e=>JSON.stringify(parseFormula(e.formula))===key&&Object.keys(e.variable_assignment).length===2&&e.variable_assignment.p===assignment.p&&e.variable_assignment.q===assignment.q);
   if(!row){row={id:randomUUID(),version:'approved-test-variant-v1',formula,variable_assignment:assignment,correct_value:correct,target_connective:ast.type,difficulty_level:2};
    await client.query('INSERT INTO exercises(id,version,formula,variable_assignment,correct_value,target_connective,difficulty_level) VALUES($1,$2,$3,$4,$5,$6,$7)',[row.id,row.version,formula,JSON.stringify(assignment),correct,ast.type,2]);created.push(row.id);rows.push(row);
   }
   assert.equal(row.correct_value,correct);
   items[position-1]={exerciseId:row.id,version:row.version,formula:row.formula,variableAssignment:assignment};
  }
 }
 assert.equal(created.length,6);assert.equal(pre.filter(Boolean).length,10);assert.equal(post.filter(Boolean).length,10);
 for(const [id,kind,items] of [['pretest-v1','pretest',pre],['posttest-v1','posttest',post]])await client.query('INSERT INTO test_sets(id,kind,items) VALUES($1,$2,$3)',[id,kind,JSON.stringify(items)]);
 await client.query('COMMIT');
 const report={createdIds:created,pretest:pre,posttest:post};writeFileSync('../docs/published-test-sets.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({created:created.length,reservations:20,pretest:pre.length,posttest:post.length,report:'docs/published-test-sets.json'}));
} catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();await pool.end();}
