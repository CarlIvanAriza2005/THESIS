import { readFile } from 'node:fs/promises';
import { createPool } from '../src/persistence/pool.js';
import { testItemView } from '../src/application/services/test-assessment.service.js';
// Explicit author configuration only; no generated or randomly chosen test items.
const input=JSON.parse(await readFile(process.argv[2],'utf8'));
if(!input.id || !['pretest','posttest'].includes(input.kind) || !Array.isArray(input.exerciseIds) ||
  !input.exerciseIds.length || new Set(input.exerciseIds).size!==input.exerciseIds.length) throw new Error('Provide id, kind, and unique ordered exerciseIds.');
const pool=createPool(),client=await pool.connect();
try {
  await client.query('BEGIN');
  const items=[];
  for(const id of input.exerciseIds) {
    const item=(await client.query(`SELECT id AS "exerciseId",version,formula,variable_assignment AS "variableAssignment"
      FROM exercises WHERE id=$1`,[id])).rows[0];
    if(!item) throw new Error(`Exercise not found: ${id}`);
    testItemView(item); items.push(item);
  }
  // Existing versions cannot be overwritten by this tool. Publish a new ID instead.
  await client.query('INSERT INTO test_sets(id,kind,items) VALUES ($1,$2,$3)',[input.id,input.kind,JSON.stringify(items)]);
  await client.query('COMMIT');console.log(`Created ${input.kind} set ${input.id}: ${items.length} ordered items.`);
} catch(error) { await client.query('ROLLBACK');throw error; }
finally {client.release();await pool.end();}
