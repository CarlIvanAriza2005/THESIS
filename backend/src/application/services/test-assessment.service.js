import { parseFormula } from '../../domain/logic/formula-parser.js';
import { evaluateFormula } from '../../domain/logic/truth-evaluator.js';
import { readFormulaInEnglish, readStepInEnglish } from '../../domain/logic/english-reading.js';
import { assessResponse } from '../../domain/diagnostics/assess-response.js';
import { ApplicationError } from '../errors.js';
import { sanitizeTiming, TEST_TIMING_VERSION } from '../../domain/test-timing.js';
const invalid = message => new ApplicationError(400,'INVALID_REQUEST',message);
function sessionId(id) { if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw invalid('Invalid test session ID.'); }
function exact(object,keys) { return object && typeof object==='object' && !Array.isArray(object) && Object.keys(object).length===keys.length && keys.every(key=>Object.hasOwn(object,key)); }

export function testItemView(item) {
  const ast = parseFormula(item.formula);
  const evaluated = evaluateFormula(ast,item.variableAssignment);
  // path -> AST node (same path scheme as the evaluator and exerciseView), for each step's English.
  const nodeAt = {};
  (function visit(node,path){
    nodeAt[path]=node;
    if(node.type==='variable') return;
    for(const edge of node.type==='negation'?['operand']:['left','right']) visit(node[edge],`${path==='/'?'':path}/${edge}`);
  })(ast,'/');
  return {exerciseId:item.exerciseId,formula:item.formula,english:readFormulaInEnglish(ast),variableAssignment:{...item.variableAssignment},
    intermediateSteps:Object.entries(evaluated.nodes).filter(([path,node])=>path!=='/'&&node.type!=='variable')
      .map(([operationPath,node])=>({operationPath,formula:node.subformula,english:readStepInEnglish(nodeAt[operationPath])}))};
}
export function createTestAssessmentService(repository) {
  // carried (migration 017): questions answered on the student's earlier version of this test. They
  // are listed with carried: true and are not asked again; their earlier answers are kept.
  const carriedSet = session => new Set((session.carried ?? []).map(c => c.position));
  const view = session => { const carried = carriedSet(session);
    return {sessionId:session.id,testSetId:session.test_set_id,kind:session.kind,
      status:session.submitted_at?'submitted':'in-progress',carriedCount:carried.size,
      exercises:session.items.map((item,position)=>({...testItemView(item),...(carried.has(position)?{carried:true}:{})}))}; };
  return {
    async start(body,studentId) {
      if(!exact(body,['testSetId']) || typeof body.testSetId!=='string' || !body.testSetId.trim()) throw invalid('Supply testSetId only.');
      return view(await repository.start(body.testSetId,studentId));
    },
    async read(id,studentId) { sessionId(id); return view(await repository.read(id,studentId)); },
    async submit(id,studentId,body) {
      sessionId(id);
      // answers, plus an optional timing field (research only; never validated, so it can never reject).
      const keys=body&&typeof body==='object'&&!Array.isArray(body)?Object.keys(body):null;
      if(!keys || !keys.includes('answers') || !keys.every(key=>key==='answers'||key==='timing') || !Array.isArray(body.answers)) throw invalid('Supply an answers array only.');
      const timing=session=>({version:TEST_TIMING_VERSION,rows:sanitizeTiming(body.timing,session.items.length)});
      // answers: one per question still to answer (not carried), in test order. Timing positions are
      // the question positions in the full test.
      return repository.submit(id,studentId,session=>{
        const carried=carriedSet(session);
        const open=session.items.map((item,position)=>({item,position})).filter(q=>!carried.has(q.position));
        if(body.answers.length!==open.length) throw invalid('Answer every question before submitting.');
        const records=session.items.map(()=>null);
        open.forEach(({item,position},index)=>{
          const answer=body.answers[index];
          if(!exact(answer,['exerciseId','response']) || answer.exerciseId!==item.exerciseId) throw invalid('Answers must match the complete test order.');
          const expected=testItemView(item).intermediateSteps.map(step=>step.operationPath);
          const response=answer.response;
          if(!exact(response,['finalValue','intermediateValues']) || !Array.isArray(response.intermediateValues) ||
            response.intermediateValues.length!==expected.length ||
            !['true','false'].includes(response.finalValue) ||
            response.intermediateValues.some((step,i)=>!exact(step,['operationPath','value']) || step.operationPath!==expected[i] || !['true','false'].includes(step.value))) {
            throw invalid('Each final and intermediate response must be true or false in the supplied order.');
          }
          // No practice assessment service, remediation, mastery, or AI dependency.
          const {diagnostic}=assessResponse(parseFormula(item.formula),item.variableAssignment,response);
          records[position]={exerciseId:item.exerciseId,response,diagnostic};
        });
        return records;
      },timing);
    },
    async results(id,studentId) { sessionId(id); return repository.results(id,studentId); },
  };
}
