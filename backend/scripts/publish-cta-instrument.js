import {readFile} from 'node:fs/promises';
import {createPool} from '../src/persistence/pool.js';
import {validateInstrument} from '../src/domain/cta/instrument.js';
const raw=JSON.parse(await readFile(process.argv[2],'utf8'));
if(raw.reviewStatus!=='expert-approved')throw new Error('Publishing for research requires explicit expert-approved status and actual review evidence. Use the pilot setup for pending content.');
const input=validateInstrument(raw);
const pool=createPool();try{await pool.query("INSERT INTO cta_instruments(id,tasks,rubric_version,rubric_descriptors,review_reference,review_status) VALUES($1,$2,$3,$4,$5,'expert-approved')",[input.id,JSON.stringify(input.tasks),input.rubricVersion,JSON.stringify(input.rubricDescriptors),input.reviewReference]);console.log('Reviewed CTA instrument published. Existing versions cannot be overwritten.');}finally{await pool.end();}
