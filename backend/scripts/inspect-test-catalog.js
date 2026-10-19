import {writeFileSync} from 'node:fs';
import {createPool} from '../src/persistence/pool.js';
import {parseFormula} from '../src/domain/logic/formula-parser.js';
import {classifyDifficulty} from '../src/domain/rule-engine/difficulty-classifier.js';
import {evaluateFormula} from '../src/domain/logic/truth-evaluator.js';
const pool=createPool();
try {
 const migrations=(await pool.query('SELECT name,applied_at FROM schema_migrations ORDER BY name')).rows;
 const rows=(await pool.query(`SELECT e.id,e.version,e.formula,e.variable_assignment,e.correct_value,e.target_connective,e.difficulty_level,
 EXISTS(SELECT 1 FROM ai_generation_logs a WHERE a.exercise_id=e.id AND a.kind='exercise' AND a.validation_status='passed') AS ai_validated
 FROM exercises e WHERE e.version='author-reviewed-28-v1' OR (e.target_connective='negation' AND EXISTS(SELECT 1 FROM ai_generation_logs a WHERE a.exercise_id=e.id AND a.kind='exercise' AND a.validation_status='passed'))
 ORDER BY e.target_connective,e.difficulty_level,e.formula,e.id`)).rows;
 const exercises=rows.map((e,i)=>{const ast=parseFormula(e.formula);return {...e,label:`E${String(i+1).padStart(2,'0')}`,computedLevel:classifyDifficulty(ast).level,verified:e.correct_value===evaluateFormula(ast,e.variable_assignment).correctValue,canonical:JSON.stringify(ast)};});
 const sets=(await pool.query('SELECT id,kind,jsonb_array_length(items) AS count FROM test_sets ORDER BY id')).rows;
 writeFileSync('../docs/test-set-inventory.json',JSON.stringify({migrations,sets,exercises},null,2));
 console.log(JSON.stringify({migrations,sets,exercises}));
}finally{await pool.end();}
