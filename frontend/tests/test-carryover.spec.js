import {test,expect} from '@playwright/test';
// Mocked API only (start the dev server first: npm run dev -- --port 5174 --strictPort).
// Carry-over (2026-11-29, adviser-approved): questions answered on the student's earlier version of
// the test come marked carried; only the new ones are asked, and the submission holds answers for
// those only, with timing at their positions in the full test.
const root='http://127.0.0.1:5174';
const token=`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+900,sub:'carry-student'})).toString('base64url')}.test`;
const SESSION='20000000-0000-4000-8000-000000000009';
const session={sessionId:SESSION,testSetId:'pretest-v6',kind:'pretest',status:'in-progress',carriedCount:2,exercises:[
  {exerciseId:'q1',formula:'¬p',variableAssignment:{p:true},intermediateSteps:[],carried:true},
  {exerciseId:'q2',formula:'p -> q',variableAssignment:{p:true,q:false},intermediateSteps:[]},
  {exerciseId:'q3',formula:'p∧q',variableAssignment:{p:true,q:true},intermediateSteps:[],carried:true},
  {exerciseId:'q4',formula:'p∨q',variableAssignment:{p:false,q:false},intermediateSteps:[]}]};

test('only the new questions are asked; the earlier answers are kept and not sent again',async({page})=>{
  const submissions=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token,email:'carry@example.test'});
  await page.route('**/api/v1/**',route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,''),method=route.request().method();
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path===`/tests/sessions/${SESSION}`)return route.fulfill({json:session});
    if(path===`/tests/sessions/${SESSION}/submit`&&method==='POST'){submissions.push(route.request().postDataJSON());return route.fulfill({json:{sessionId:SESSION,status:'submitted',resultsUrl:'x'}});}
    if(path===`/tests/sessions/${SESSION}/results`)return route.fulfill({json:{sessionId:SESSION,testSetId:'pretest-v6',kind:'pretest',status:'submitted',correct:3,total:4,submittedAt:'2026-11-29T00:00:00.000Z'}});
    if(path==='/tests/focus')return route.fulfill({json:{status:'available',areas:[]}});
    return route.abort();
  });
  await page.goto(`${root}/tests/sessions/${SESSION}`);
  await expect(page.getByTestId('carried-notice')).toHaveText('Your answers to 2 questions from your earlier test are kept. Answer the 2 new questions to finish this test.');
  await expect(page.getByTestId('question-counter')).toHaveText('Question 1 of 2');
  await expect(page.getByTestId('test-formula')).toHaveText('p -> q');
  await page.locator('input[name="0:final"][value="false"]').check({force:true});
  await page.getByRole('button',{name:'Next'}).click();
  await expect(page.getByTestId('question-counter')).toHaveText('Question 2 of 2');
  await expect(page.getByTestId('test-formula')).toHaveText('p∨q');
  await page.locator('input[name="1:final"][value="false"]').check({force:true});
  await page.getByRole('button',{name:/review/i}).click();
  await page.getByRole('button',{name:/submit/i}).click();
  await expect(page).toHaveURL(new RegExp(`/tests/sessions/${SESSION}/results`));
  expect(submissions).toHaveLength(1);
  expect(submissions[0].answers.map(a=>[a.exerciseId,a.response.finalValue])).toEqual([['q2','false'],['q4','false']]);
  expect(submissions[0].timing.map(t=>t.position)).toEqual([1,3]);
  expect(errors).toEqual([]);
});
