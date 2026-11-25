import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:5174';
test('test screen sends one complete submission and never requests teaching feedback',async({page})=>{
  const token=`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+900})).toString('base64url')}.test`;
  await page.addInitScript(session=>sessionStorage.setItem('logic-lab-session',JSON.stringify(session)),{token,email:'test-mode@example.test'});
  let submitted=false;const requests=[],submissions=[];
  const session={sessionId:'10000000-0000-4000-8000-000000000001',testSetId:'pretest-v1',kind:'pretest',status:'in-progress',exercises:[
    {exerciseId:'e1',formula:'p ∧ ¬q',variableAssignment:{p:true,q:true},intermediateSteps:[{operationPath:'/right',formula:'¬q'}]},
    {exerciseId:'e2',formula:'p -> q',variableAssignment:{p:true,q:false},intermediateSteps:[]},
  ]};
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/v1','');
    // The app checks research-consent status and the account role; everything else must be test-mode traffic.
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/session')return route.fulfill({json:{role:'student'}});   // the app-wide role check
    requests.push(path);
    if(path==='/tests/sets')return route.fulfill({json:{testSets:[{id:'pretest-v1',kind:'pretest',count:2}]}});
    if(path==='/tests/active')return route.fulfill({json:{sessionId:null}});
    if(path.endsWith('/results'))return route.fulfill({status:submitted?200:409,json:submitted?{...session,status:'submitted',correct:1,total:2}:{error:{message:'Results are available only after full submission.'}}});
    if(path.endsWith('/submit')){submitted=true;submissions.push(route.request().postDataJSON());return route.fulfill({json:{sessionId:session.sessionId,status:'submitted'}});}
    if(path==='/tests/sessions'||path===`/tests/sessions/${session.sessionId}`)return route.fulfill({json:session});
    return route.abort();
  });
  await page.goto(`${origin}/tests`);
  // The test list is not a test: no in-progress notice until a test is started.
  await expect(page.getByRole('button',{name:'Start or view test'})).toBeVisible();
  await expect(page.getByText(/feedback will not be shown until you finish/)).toHaveCount(0);
  await page.getByRole('button',{name:'Start or view test'}).click();
  // The same short guide comes first; the test starts only after "I've read this".
  await expect(page.getByTestId('pre-test-guide')).toBeVisible();
  await expect(page.getByText(/feedback will not be shown until you finish/)).toHaveCount(0);
  await page.getByRole('button',{name:"I've read this"}).click();
  await expect(page.getByRole('heading',{name:'Test in progress'})).toBeVisible();
  await expect(page.getByText(/feedback will not be shown until you finish/)).toBeVisible();
  await page.locator('input[name="0:/right"][value="true"]').check();
  expect(submissions).toHaveLength(0);
  await page.locator('input[name="0:final"][value="true"]').check();
  // One question per screen.
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.locator('input[name="1:final"][value="false"]').check();
  await expect(page.getByText('AI explanation',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Your next step',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('meter')).toHaveCount(0);
  await page.getByRole('button',{name:'Review answers'}).click();
  await page.getByRole('button',{name:'Finish and submit all answers'}).click();
  await expect(page.getByRole('heading',{name:'1 / 2 correct'})).toBeVisible();
  // The answers are unchanged; per-question timing rides along as an optional field.
  expect(submissions.map(s=>s.timing.length)).toEqual([2]);
  expect(submissions.map(({timing,...rest})=>rest)).toEqual([{answers:[{exerciseId:'e1',response:{finalValue:'true',intermediateValues:[{operationPath:'/right',value:'true'}]}},{exerciseId:'e2',response:{finalValue:'false',intermediateValues:[]}}]}]);
  expect(requests.every(path=>path.startsWith('/tests/'))).toBe(true);
});
