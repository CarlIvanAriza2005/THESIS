import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createPool} from '../src/persistence/pool.js';
import {storeExerciseCandidate} from '../src/persistence/store-exercise-candidate.js';
import {createRepositories} from '../src/persistence/repositories.js';
import {OpenAIProvider} from '../src/integrations/ai/providers/openai-provider.js';
import {buildExercisePrompt} from '../src/integrations/ai/prompts/index.js';
import {CONNECTIVES} from '../src/domain/logic/formula.js';
import {validateExerciseCandidate} from '../src/domain/logic/exercise-candidate-validator.js';
const directory=new URL('../../docs/ai-exercise-level1-batch/',import.meta.url);
mkdirSync(directory,{recursive:true});
if(existsSync(new URL('report.json',directory))) throw new Error('Batch report already exists; refusing accidental rerun and additional charges.');
const pool=createPool();
const report={startedAt:new Date().toISOString(),calls:0,results:[]};
const save=()=>writeFileSync(new URL('report.json',directory),JSON.stringify(report,null,2));
try {
 const samples=JSON.parse(readFileSync(new URL('../../docs/ai-exercise-v3-level2-samples/results.json',import.meta.url),'utf8'));
 const accepted=samples.find(s=>s.connectiveType==='negation');
 report.priorNegation=await storeExerciseCandidate(pool,{candidate:accepted.pending.candidate,connectiveType:'negation',difficulty:2,promptVersion:accepted.pending.promptVersion,generationId:accepted.pending.generationId});
 save(); console.log(JSON.stringify({priorNegation:report.priorNegation}));
 for(const connectiveType of CONNECTIVES) {
  for(let index=1;index<=5;index++) {
   const label=`${connectiveType}-${index}`;
   const prompt=buildExercisePrompt({connectiveType,difficulty:1});
   writeFileSync(new URL(`${label}.prompt.json`,directory),JSON.stringify(prompt,null,2));
   let calls=0;
   const provider=new OpenAIProvider({fetchImpl:async(...args)=>{
    if(++calls>1)throw new Error('Batch allows exactly one API call per candidate.');
    report.calls++;save();
    const response=await fetch(...args);
    if(!response.ok)return response;
    return {ok:true,async json(){
     const raw=await response.text();
     writeFileSync(new URL(`${label}.response.json`,directory),raw);
     return JSON.parse(raw);
    }};
   }});
   let result;
   try{
    const candidate=await provider.generateExerciseVariant({connectiveType,difficulty:1,prompt});
    result={label,connectiveType,candidate,...await storeExerciseCandidate(pool,{candidate,connectiveType,difficulty:1,promptVersion:prompt.version})};
   }catch(error){result={label,connectiveType,stored:false,error:error.code??'generation-or-storage-failed'};}
   report.results.push(result);save();
   console.log(JSON.stringify({label,stored:result.stored,reason:result.evidence?.reason??result.error??'accepted'}));
  }
 }
 const stored=await createRepositories(pool).exerciseCatalog.listValidated();
 report.coverage=[];
 for(const connectiveType of CONNECTIVES)for(const difficulty of [1,2,3]){
  const eligible=stored.filter(e=>{
   if(e.targetConnective!==connectiveType)return false;
   const v=validateExerciseCandidate({formula:e.formula,variableAssignment:e.variableAssignment,proposedCorrectValue:e.correctValue},connectiveType,{difficulty});
   return v.validationStatus==='passed'&&(e.difficultyLevel==null||e.difficultyLevel===v.evidence.actualDifficulty);
  });
  report.coverage.push({connectiveType,difficulty,count:eligible.length,ids:eligible.map(e=>e.id)});
 }
 report.completedAt=new Date().toISOString();save();
 console.log(JSON.stringify({calls:report.calls,acceptance:CONNECTIVES.map(c=>({connectiveType:c,accepted:report.results.filter(r=>r.connectiveType===c&&r.stored).length,total:5})),coverage:report.coverage}));
}finally{await pool.end();}
