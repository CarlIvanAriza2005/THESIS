// Publishes a reviewed CTA instrument for research use.
//   node --env-file=.env scripts/publish-cta-instrument.js <instrument.json> [--dry-run]
// The JSON must carry reviewStatus "adviser-approved" (the adopted design: the thesis adviser
// reviews the tasks) or "expert-approved" (kept for compatibility), plus a reviewReference to
// the actual review evidence. Pending content uses scripts/setup-cta-pilot.js instead.
// --dry-run runs every check and prints what would be published, writing nothing.
// Existing instruments are never overwritten.
import {readFile} from 'node:fs/promises';
import {createPool} from '../src/persistence/pool.js';
import {publishCTAInstrument} from '../src/persistence/cta-publication.js';
const args=process.argv.slice(2);
const dryRun=args.includes('--dry-run');
const files=args.filter(a=>a!=='--dry-run');
if(files.length!==1)throw new Error('Usage: publish-cta-instrument.js <instrument.json> [--dry-run]');
const raw=JSON.parse(await readFile(files[0],'utf8'));
const u=new URL(process.env.DATABASE_URL??'postgres://unset/unset');
console.log(`Database: ${u.hostname}/${u.pathname.slice(1)}. Mode: ${dryRun?'dry run (nothing written)':'PUBLISH'}.`);
const pool=createPool();
try{
 const r=await publishCTAInstrument(pool,raw,{dryRun});
 console.log(JSON.stringify(r,null,2));
 console.log(dryRun?'Dry run: checks passed; rerun without --dry-run to publish.':`Reviewed CTA instrument ${r.id} published (${r.reviewStatus}). Existing versions cannot be overwritten.`);
}finally{await pool.end();}
