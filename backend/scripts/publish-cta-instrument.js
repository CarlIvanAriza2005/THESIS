// Publishes a reviewed CTA instrument for research use.
//   node --env-file=.env scripts/publish-cta-instrument.js <instrument.json>
// The JSON must carry reviewStatus "adviser-approved" (the adopted design: the thesis adviser
// reviews the tasks) or "expert-approved" (kept for compatibility), plus a reviewReference to
// the actual review evidence. Pending content uses scripts/setup-cta-pilot.js instead.
// Existing instruments are never overwritten.
import {readFile} from 'node:fs/promises';
import {createPool} from '../src/persistence/pool.js';
import {publishCTAInstrument} from '../src/persistence/cta-publication.js';
const raw=JSON.parse(await readFile(process.argv[2],'utf8'));
const pool=createPool();
try{const {id,reviewStatus}=await publishCTAInstrument(pool,raw);console.log(`Reviewed CTA instrument ${id} published (${reviewStatus}). Existing versions cannot be overwritten.`);}finally{await pool.end();}
