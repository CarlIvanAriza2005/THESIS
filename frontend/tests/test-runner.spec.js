import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/test-runner.spec.js
// One question per screen, review screen, automatic saving, and per-question timing sent with
// the submission (never shown).
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds,sub:'runner-student'})).toString('base64url')}.test`;
const SESSION='20000000-0000-4000-8000-000000000003';
const session={sessionId:SESSION,testSetId:'pretest-v3',kind:'pretest',status:'in-progress',exercises:[
  {exerciseId:'q1',formula:'¬(p↔q)',variableAssignment:{p:true,q:true},intermediateSteps:[{operationPath:'/operand',formula:'p↔q'}]},
  {exerciseId:'q2',formula:'p -> q',variableAssignment:{p:true,q:false},intermediateSteps:[]},
  {exerciseId:'q3',formula:'p∧q',variableAssignment:{p:true,q:true},intermediateSteps:[]}]};

async function mock(page){
  const submissions=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'runner@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,''),method=route.request().method();
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path===`/tests/sessions/${SESSION}`)return route.fulfill({json:session});
    if(path===`/tests/sessions/${SESSION}/submit`&&method==='POST'){submissions.push(route.request().postDataJSON());return route.fulfill({json:{sessionId:SESSION,status:'submitted',resultsUrl:'x'}});}
    if(path===`/tests/sessions/${SESSION}/results`)return route.fulfill({json:{sessionId:SESSION,testSetId:'pretest-v3',kind:'pretest',status:'submitted',correct:2,total:3,submittedAt:'2026-11-25T00:00:00.000Z'}});
    if(path==='/tests/focus')return route.fulfill({json:{status:'available',areas:[]}});
    return route.abort();
  });
  return {submissions,errors};
}
const pick=(page,name,value)=>page.locator(`input[name="${name}"][value="${value}"]`).check({force:true});
const setVisibility=(page,state)=>page.evaluate(s=>{Object.defineProperty(document,'visibilityState',{value:s,configurable:true});document.dispatchEvent(new Event('visibilitychange'));},state);

test('one question per screen with Back/Next, symbol names, a review screen listing unanswered questions, then submit',async({page})=>{
  const {submissions,errors}=await mock(page);
  await page.goto(`${root}/tests/sessions/${SESSION}`);
  // Top bar: Home and Sign out (2026-11-26).
  await expect(page.getByTestId('header-home')).toHaveAttribute('href','/app');
  await expect(page.locator('.practice-header').getByRole('button',{name:'Sign out'})).toBeVisible();
  await expect(page.getByTestId('question-counter')).toHaveText('Question 1 of 3');
  await expect(page.getByTestId('test-question')).toHaveCount(1);
  await expect(page.getByTestId('answers-saved-note')).toContainText('saved automatically');
  await expect(page.getByTestId('test-step-note')).toHaveText('Why steps? Solve the smaller parts first, then use their values for the whole statement.');
  await expect(page.getByTestId('test-formula').locator('[data-symbol="biconditional"]')).toHaveAttribute('title','↔ (if and only if)');
  await expect(page.getByTestId('symbol-legend')).toContainText('¬ (not)');
  await pick(page,'0:/operand','true');await pick(page,'0:final','false');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByTestId('question-counter')).toHaveText('Question 2 of 3');
  await expect(page.getByTestId('test-formula').locator('[data-symbol="implication"]')).toHaveAttribute('title','→ (if … then)');
  await page.getByRole('button',{name:'Back'}).click();
  await expect(page.getByTestId('question-counter')).toHaveText('Question 1 of 3');
  await expect(page.locator('input[name="0:final"][value="false"]')).toBeChecked();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Review answers'}).click();
  // Review: questions 2 and 3 unanswered; submit is not possible yet.
  const review=page.getByTestId('review-screen');
  await expect(review.getByTestId('review-1')).toHaveAttribute('data-answered','true');
  await expect(review.getByTestId('review-2')).toHaveAttribute('data-answered','false');
  await expect(review.getByTestId('unanswered')).toContainText('Go to question 2');
  await expect(review.getByTestId('unanswered')).toContainText('Go to question 3');
  await expect(review.getByRole('button',{name:'Finish and submit all answers'})).toBeDisabled();
  await review.getByTestId('unanswered').getByRole('button',{name:'Go to question 2'}).click();
  await expect(page.getByTestId('question-counter')).toHaveText('Question 2 of 3');
  await pick(page,'1:final','false');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await pick(page,'2:final','true');
  await page.getByRole('button',{name:'Review answers'}).click();
  await expect(page.getByTestId('all-answered')).toBeVisible();
  expect(submissions).toEqual([]);
  await page.getByRole('button',{name:'Finish and submit all answers'}).click();
  await expect(page).toHaveURL(/\/results$/);
  expect(submissions).toHaveLength(1);
  expect(submissions[0].answers).toEqual([
    {exerciseId:'q1',response:{finalValue:'false',intermediateValues:[{operationPath:'/operand',value:'true'}]}},
    {exerciseId:'q2',response:{finalValue:'false',intermediateValues:[]}},
    {exerciseId:'q3',response:{finalValue:'true',intermediateValues:[]}}]);
  expect(errors).toEqual([]);
});

test('timing: active visible time per question (paused while hidden), time to first answer, answer changes; never shown',async({page})=>{
  const {submissions}=await mock(page);
  await page.goto(`${root}/tests/sessions/${SESSION}`);
  await expect(page.getByTestId('question-counter')).toHaveText('Question 1 of 3');   // timing starts when the question shows
  await page.waitForTimeout(300);
  await pick(page,'0:/operand','false');                       // first answer on question 1
  await pick(page,'0:/operand','true');                        // a change
  await pick(page,'0:final','true');
  await pick(page,'0:final','false');                          // another change
  await setVisibility(page,'hidden');await page.waitForTimeout(1500);await setVisibility(page,'visible');   // not counted
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await pick(page,'1:final','false');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await pick(page,'2:final','true');
  await page.getByRole('button',{name:'Review answers'}).click();
  const visible=await page.locator('body').innerText();
  expect(visible).not.toMatch(/\bms\b|seconds|active time|answer changes|timing/i);
  await page.getByRole('button',{name:'Finish and submit all answers'}).click();
  await expect(page).toHaveURL(/\/results$/);
  const timing=submissions[0].timing;
  expect(timing.map(t=>t.position)).toEqual([0,1,2]);
  for(const t of timing)expect(Object.keys(t).sort()).toEqual(['activeMs','answerChanges','firstAnswerMs','position']);
  expect(timing[0].answerChanges).toBe(2);
  expect(timing[1].answerChanges).toBe(0);
  expect(timing[0].firstAnswerMs).toBeGreaterThanOrEqual(250);
  expect(timing[0].firstAnswerMs).toBeLessThanOrEqual(timing[0].activeMs);
  expect(timing[0].activeMs).toBeLessThan(1500);                // the 1.5 s while hidden is excluded
  expect(await page.locator('body').innerText()).not.toMatch(/\bms\b|active time|answer changes/i);
});

test('saved answers come back after a reload, on the one-question screen',async({page})=>{
  const {submissions}=await mock(page);
  await page.goto(`${root}/tests/sessions/${SESSION}`);
  await pick(page,'0:final','true');
  await page.reload();
  await expect(page.getByTestId('answers-restored')).toContainText('Restored 1 saved answer');
  await expect(page.locator('input[name="0:final"][value="true"]')).toBeChecked();
  expect(submissions).toEqual([]);
});
