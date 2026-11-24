import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:5174';
const STUDENT='20000000-0000-4000-8000-000000000001',OTHER='20000000-0000-4000-8000-000000000002';
const SESSION_ID='10000000-0000-4000-8000-000000000009';
const tokenFor=(sub,minutes=240)=>`test.${Buffer.from(JSON.stringify({sub,exp:Math.floor(Date.now()/1000)+minutes*60})).toString('base64url')}.test`;
const storageKey=sub=>`logic-lab-test-answers:${sub}:${SESSION_ID}`;
const session={sessionId:SESSION_ID,testSetId:'pretest-v2',kind:'pretest',status:'in-progress',exercises:[
  {exerciseId:'e1',formula:'p ∧ ¬q',variableAssignment:{p:true,q:true},intermediateSteps:[{operationPath:'/right',formula:'¬q'}]},
  {exerciseId:'e2',formula:'p -> q',variableAssignment:{p:true,q:false},intermediateSteps:[]},
]};

async function mockApi(page){
  const state={submitted:false,submissions:[]};
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/v1','');
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/tests/sets')return route.fulfill({json:{testSets:[],posttestLocked:false}});
    if(path==='/tests/active')return route.fulfill({json:{sessionId:state.submitted?null:SESSION_ID}});
    if(path.endsWith('/results'))return route.fulfill({status:state.submitted?200:409,json:state.submitted?{...session,status:'submitted',correct:2,total:2}:{error:{message:'Not yet.'}}});
    if(path.endsWith('/submit')){state.submitted=true;state.submissions.push(route.request().postDataJSON());return route.fulfill({json:{sessionId:SESSION_ID,status:'submitted'}});}
    if(path===`/tests/sessions/${SESSION_ID}`)return route.fulfill({json:state.submitted?{...session,status:'submitted'}:session});
    return route.abort();
  });
  return state;
}
// Signs in by placing a session in sessionStorage, as the app does after login.
const signIn=(page,sub)=>page.evaluate(([token,email])=>sessionStorage.setItem('logic-lab-session',JSON.stringify({token,email})),[tokenFor(sub),`${sub.slice(-4)}@example.test`]);
const saved=(page,sub)=>page.evaluate(key=>localStorage.getItem(key),storageKey(sub));

test('unsubmitted answers survive a refresh and signing back in, stay per student, and clear on submit',async({page})=>{
  const api=await mockApi(page);
  await page.goto(`${origin}/login`);await signIn(page,STUDENT);
  await page.goto(`${origin}/tests/sessions/${SESSION_ID}`);
  await expect(page.getByRole('heading',{name:'Test in progress'})).toBeVisible();
  await expect(page.getByTestId('answers-restored')).toHaveCount(0);
  await page.locator('input[name="0:/right"][value="false"]').check();
  await page.getByRole('button',{name:'Next',exact:true}).click();   // one question per screen
  await page.locator('input[name="1:final"][value="false"]').check();
  expect(JSON.parse(await saved(page,STUDENT))).toEqual({'0:/right':'false','1:final':'false'});
  expect(api.submissions).toHaveLength(0);

  // Refresh mid-test.
  await page.reload();
  await expect(page.getByTestId('answers-restored')).toContainText('Restored 2 saved answers');
  await expect(page.locator('input[name="0:/right"][value="false"]')).toBeChecked();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.locator('input[name="1:final"][value="false"]')).toBeChecked();

  // The session token is lost (expiry or a closed tab) and the same student signs back in with a new token.
  await page.evaluate(()=>sessionStorage.clear());await signIn(page,STUDENT);
  await page.goto(`${origin}/tests/sessions/${SESSION_ID}`);
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.locator('input[name="1:final"][value="false"]')).toBeChecked();

  // Another student on the same browser sees none of it.
  await page.evaluate(()=>sessionStorage.clear());await signIn(page,OTHER);
  await page.goto(`${origin}/tests/sessions/${SESSION_ID}`);
  await expect(page.getByRole('heading',{name:'Test in progress'})).toBeVisible();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.locator('input[name="1:final"][value="false"]')).not.toBeChecked();
  await expect(page.getByTestId('answers-restored')).toHaveCount(0);
  expect(await saved(page,STUDENT)).not.toBeNull();

  // Back as the first student: finish and submit. The payload is unchanged and storage clears.
  await page.evaluate(()=>sessionStorage.clear());await signIn(page,STUDENT);
  await page.goto(`${origin}/tests/sessions/${SESSION_ID}`);
  await expect(page.locator('input[name="0:/right"][value="false"]')).toBeChecked();
  await page.locator('input[name="0:final"][value="false"]').check();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Review answers'}).click();
  await page.getByRole('button',{name:'Finish and submit all answers'}).click();
  await expect(page.getByRole('heading',{name:'2 / 2 correct'})).toBeVisible();
  // The answers are unchanged; per-question timing rides along as an optional field.
  expect(api.submissions.map(s=>s.timing.length)).toEqual([2]);
  expect(api.submissions.map(({timing,...rest})=>rest)).toEqual([{answers:[{exerciseId:'e1',response:{finalValue:'false',intermediateValues:[{operationPath:'/right',value:'false'}]}},
    {exerciseId:'e2',response:{finalValue:'false',intermediateValues:[]}}]}]);
  expect(await saved(page,STUDENT)).toBeNull();
});

test('signing out discards that student\'s unsubmitted answers; stored junk is never restored',async({page})=>{
  await mockApi(page);
  await page.goto(`${origin}/login`);await signIn(page,STUDENT);
  // Foreign keys and values are ignored on restore.
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({'1:final':'true','9:final':'true','0:/left':'false','0:final':'maybe'})),storageKey(STUDENT));
  await page.goto(`${origin}/tests/sessions/${SESSION_ID}`);
  await expect(page.getByTestId('answers-restored')).toContainText('Restored 1 saved answer from');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.locator('input[name="1:final"][value="true"]')).toBeChecked();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.locator('input[name="0:/right"][value="true"]').check();
  expect(await saved(page,STUDENT)).not.toBeNull();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect.poll(()=>saved(page,STUDENT)).toBeNull();
});
