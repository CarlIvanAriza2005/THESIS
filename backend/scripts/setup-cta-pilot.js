import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPool} from '../src/persistence/pool.js';
import {validateInstrument} from '../src/domain/cta/instrument.js';
const draft=JSON.parse(await readFile(new URL('../../docs/cta-author-draft-v1.json',import.meta.url),'utf8'));
validateInstrument(draft);
assert.equal(draft.reviewStatus,'pending-expert-review');
const pool=createPool(),c=await pool.connect();
try{
 await c.query('BEGIN');
 const account=(await c.query('SELECT id FROM students WHERE lower(email)=$1',['test@example.test'])).rows[0];
 assert.ok(account,'Existing test@example.test account not found; no account was created.');
 await c.query('INSERT INTO researcher_accounts(account_id) VALUES($1) ON CONFLICT DO NOTHING',[account.id]);
 await c.query('INSERT INTO cta_instruments(id,tasks,rubric_version,rubric_descriptors,review_reference,review_status,pilot_enabled) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO NOTHING',[draft.id,JSON.stringify(draft.tasks),draft.rubricVersion,JSON.stringify(draft.rubricDescriptors),draft.reviewReference,draft.reviewStatus,draft.pilotEnabled]);
 const row=(await c.query('SELECT * FROM cta_instruments WHERE id=$1',[draft.id])).rows[0];
 assert.deepEqual(row.tasks,draft.tasks);assert.deepEqual(row.rubric_descriptors,draft.rubricDescriptors);assert.equal(row.review_status,draft.reviewStatus);assert.equal(row.pilot_enabled,true);
 await c.query('COMMIT');console.log(JSON.stringify({researcherAccount:account.id,email:'test@example.test',instrumentId:row.id,tasks:row.tasks.length,reviewStatus:row.review_status,pilotEnabled:row.pilot_enabled}));
}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();await pool.end();}
