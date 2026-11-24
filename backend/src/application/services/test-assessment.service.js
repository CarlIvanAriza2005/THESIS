import { parseFormula } from '../../domain/logic/formula-parser.js';
import { evaluateFormula } from '../../domain/logic/truth-evaluator.js';
import { assessResponse } from '../../domain/diagnostics/assess-response.js';
import { ApplicationError } from '../errors.js';
import { sanitizeTiming, TEST_TIMING_VERSION } from '../../domain/test-timing.js';
const invalid = message => new ApplicationError(400,'INVALID_REQUEST',message);
function sessionId(id) { if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw invalid('Invalid test session ID.'); }
function exact(object,keys) { return object && typeof object==='object' && !Array.isArray(object) && Object.keys(object).length===keys.length && keys.every(key=>Object.hasOwn(object,key)); }

export function testItemView(item) {
  const evaluated = evaluateFormula(parseFormula(item.formula),item.variableAssignment);
  return {exerciseId:item.exerciseId,formula:item.formula,variableAssignment:{...item.variableAssignment},
    intermediateSteps:Object.entries(evaluated.nodes).filter(([path,node])=>path!=='/'&&node.type!=='variable')
      .map(([operationPath,node])=>({operationPath,formula:node.subformula}))};
}
export function createTestAssessmentService(repository) {
  const view = session => ({sessionId:session.id,testSetId:session.test_set_id,kind:session.kind,
    status:session.submitted_at?'submitted':'in-progress',exercises:session.items.map(testItemView)});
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
      return repository.submit(id,studentId,session=>{
        if(body.answers.length!==session.items.length) throw invalid('Answer every question before submitting.');
        return session.items.map((item,index)=>{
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
          return {exerciseId:item.exerciseId,response,diagnostic};
        });
      },timing);
    },
    async results(id,studentId) { sessionId(id); return repository.results(id,studentId); },
  };
}
