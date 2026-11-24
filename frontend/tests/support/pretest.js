// Real-API specs: practice opens only after the pre-test (server lock, 409 PRETEST_REQUIRED),
// so a fresh spec account submits the published pre-test first, through the same client.
// Every answer is "true"; the score does not matter to these specs.
export async function submitPretest(page){
  await page.evaluate(async()=>{
    const {apiRequest}=await import('/src/api/client.js');
    const pre=(await apiRequest('/tests/sets')).testSets.find(s=>s.kind==='pretest');
    if(!pre)throw new Error('No pre-test is published in this database.');
    const session=await apiRequest('/tests/sessions',{body:{testSetId:pre.id}});
    await apiRequest(`/tests/sessions/${session.sessionId}/submit`,{body:{answers:session.exercises.map(e=>({exerciseId:e.exerciseId,
      response:{finalValue:'true',intermediateValues:e.intermediateSteps.map(step=>({operationPath:step.operationPath,value:'true'}))}}))}});
  });
}
// Spec accounts are recognisable in thesis_dev: every email starts with this prefix.
export const TEST_EMAIL_PREFIX='e2e-test-';
