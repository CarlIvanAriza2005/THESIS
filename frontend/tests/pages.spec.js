import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/pages.spec.js
// Guide before both tests, test labels, guide and symbol sheet routes, lesson cards, landing
// "What is this?", step tracker, and no truth rule anywhere a student sees before the pre-test.
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const RULES=/only when|is true when|is false when|true if|false if|at least one|same value|opposite|flips|both true|both false|or both/i;
const session={sessionId:'10000000-0000-4000-8000-000000000009',testSetId:'pretest-v3',kind:'pretest',status:'in-progress',
  exercises:[{exerciseId:'e1',formula:'¬(p↔q)',variableAssignment:{p:true,q:true},intermediateSteps:[{operationPath:'/operand',formula:'p↔q'}]}]};
const rows=['negation','conjunction','disjunction','implication','biconditional'].map(connectiveType=>({connectiveType,hasAttempts:false,masteryStatus:'not-mastered',currentDifficulty:null,mastery:{scoredCount:0,correctCount:0,accuracy:null,sufficientEvidence:false,mastered:false}}));
// lesson-cards-v2 shape: rule, truth table, example, common mistake (label from the server), then code.
const card={operation:'negation',formula:'¬p',rule:'SERVER RULE TEXT',truthTable:{columns:['p','¬p'],rows:[[true,false],[false,true]]},
  example:'SERVER EXAMPLE',mistakeLabel:'Common mistake',commonMistake:'SERVER MISTAKE TEXT',code:'if (!isLoggedIn) {}'};
const dashboard=({pretest=false,posttest=false}={})=>({fullName:'Pat Cruz',practiceOpen:pretest,focus:null,needsAttention:[],
  nextAction:pretest?{action:'start-practice',to:'/exercises'}:{action:'take-pretest',to:'/tests'},summary:{mastered:0,total:5,practiced:0,tests:{pretest,posttest}}});

async function mock(page,{pretest=false,posttest=false,tasks=false,kind='pretest'}={}){
  const requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace(/^.*\/api\/v1/,''),method=route.request().method();requests.push(`${method} ${path}`);
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/dashboard')return route.fulfill({json:dashboard({pretest,posttest,tasks})});
    if(path==='/progress')return route.fulfill({json:{connectives:rows}});
    if(path==='/tests/sets')return route.fulfill({json:{testSets:[{id:`${kind}-v3`,kind,count:15}],posttestLocked:kind==='pretest'}});
    if(path==='/tests/active')return route.fulfill({json:{sessionId:null}});
    if(path==='/tests/sessions'&&method==='POST')return route.fulfill({json:{...session,kind,testSetId:`${kind}-v3`}});
    if(path===`/tests/sessions/${session.sessionId}`)return route.fulfill({json:{...session,kind,testSetId:`${kind}-v3`}});
    if(/^\/(exercises|attempts|study-plan|progress\/history)/.test(path)){
      if(!pretest)return route.fulfill({status:409,json:{error:{code:'PRETEST_REQUIRED',message:'Practice opens after the pre-test.'}}});
      if(path==='/exercises/lessons')return route.fulfill({json:{version:'lesson-cards-v2',status:'pending adviser review',cards:[card]}});
      if(path==='/exercises')return route.fulfill({json:{exercises:[{exerciseId:'x1',targetConnective:'negation',difficultyLevel:2,formulaTex:'\\neg p',variableAssignment:{p:true},intermediateSteps:[]}]}});
      if(path==='/exercises/x1')return route.fulfill({json:{exerciseId:'x1',targetConnective:'negation',difficultyLevel:2,formulaTex:'\\neg p',variableAssignment:{p:true},intermediateSteps:[]}});
      if(path==='/progress/history')return route.fulfill({json:{mistakes:[],remediation:[]}});
    }
    return route.abort();
  });
  return {requests,errors};
}
const guideText=async page=>(await page.getByTestId('guide').innerText()).trim();

test('the guide comes before either test, identically, and the test starts only after "I\'ve read this"',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/tests`);
  const set=page.getByTestId('test-set-pretest');
  await expect(set.getByRole('heading',{name:'Pre-test'})).toBeVisible();
  await expect(set).toContainText('15 questions');
  await expect(page.locator('main')).not.toContainText(/pretest-v3|posttest-v3/);
  await set.getByRole('button',{name:'Start or view test'}).click();
  await expect(page.getByTestId('pre-test-guide')).toBeVisible();
  expect(requests.filter(r=>r==='POST /tests/sessions')).toEqual([]);
  const preGuide=await guideText(page);
  await page.getByRole('button',{name:"I've read this"}).click();
  await expect(page).toHaveURL(new RegExp(`/tests/sessions/${session.sessionId}$`));
  await expect(page.getByTestId('test-step-note')).toHaveText('Why steps? Solve the smaller parts first, then use their values for the whole statement.');
  expect(errors).toEqual([]);

  const post=await page.context().newPage();
  await mock(post,{pretest:true,kind:'posttest'});
  await post.goto(`${root}/tests`);
  await expect(post.getByTestId('test-set-posttest').getByRole('heading',{name:'Post-test'})).toBeVisible();
  await post.getByTestId('test-set-posttest').getByRole('button',{name:'Start or view test'}).click();
  expect(await guideText(post)).toBe(preGuide);
});

test('the guide is reachable from Learn, and the symbol sheet is a printable public page',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/exercises`);
  await expect(page.getByTestId('practice-locked')).toBeVisible();
  await page.getByTestId('guide-link').click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByTestId('guide-worked-order')).toContainText('(p → q) ∧ r');
  await expect(page.getByTestId('guide-worked-order')).not.toContainText(/\b(true|false)\b/i);
  await page.getByRole('link',{name:'Printable symbol sheet'}).click();
  await expect(page).toHaveURL(/\/symbols$/);
  const sheet=page.getByTestId('symbol-sheet');
  await expect(sheet.getByRole('heading',{name:'Symbol sheet'})).toBeVisible();
  await expect(sheet.locator('tbody tr')).toHaveCount(5);
  await expect(sheet).toContainText('p && q');
  await expect(sheet.getByRole('button',{name:'Print this sheet'})).toBeVisible();
  await page.emulateMedia({media:'print'});
  await expect(sheet.getByRole('button',{name:'Print this sheet'})).toBeHidden();
  expect(errors).toEqual([]);
});

test('nothing a student sees before the pre-test states a truth rule',async({page})=>{
  // Public pages, signed out (a signed-in visitor to / is sent to the dashboard).
  const anon=await (await page.context().browser().newContext()).newPage();
  for(const path of ['/','/login','/register','/symbols']){
    await anon.goto(`${root}${path}`);
    await anon.waitForLoadState('networkidle');
    expect(await anon.locator('body').innerText(),path).not.toMatch(RULES);
  }
  await anon.goto(`${root}/`);
  const about=anon.locator('#about');
  await expect(about.getByRole('heading',{name:'What is this?'})).toBeVisible();
  await expect(about.getByTestId('operations-table').locator('tbody tr')).toHaveCount(5);
  await expect(about.getByTestId('session-flow').locator('li')).toHaveText([/^Pre-test:/,/^Practice:/,/^Post-test:/,/^Questionnaire:/]);   // no Tasks (CTA removed 2026-12-05)
  await expect(anon.locator('#what')).toContainText('read "if p, then q"');
  // Signed in, before the pre-test.
  const {errors}=await mock(page);
  for(const path of ['/guide','/app','/tests','/exercises']){
    await page.goto(`${root}${path}`);
    await page.waitForLoadState('networkidle');
    expect(await page.locator('body').innerText(),path).not.toMatch(RULES);
  }
  await page.goto(`${root}/tests`);
  await page.getByRole('button',{name:'Start or view test'}).click();
  expect(await page.locator('body').innerText()).not.toMatch(RULES);
  expect(errors).toEqual([]);
});

test('lesson cards: none before the pre-test; from the server on practice pages after it',async({page})=>{
  const before=await mock(page);
  await page.goto(`${root}/exercises?connective=negation`);
  await expect(page.getByTestId('practice-locked')).toBeVisible();
  await expect(page.getByTestId('lesson-cards')).toHaveCount(0);
  expect(before.requests).not.toContain('GET /exercises/lessons');

  const after=await page.context().newPage();
  const {errors}=await mock(after,{pretest:true});
  await after.goto(`${root}/exercises?connective=negation`);
  const lesson=after.getByTestId('lesson-negation');
  await expect(lesson).toHaveAttribute('open','');
  // The four parts in order, then the kept code example.
  expect(await lesson.locator('[data-part]').evaluateAll(els=>els.map(e=>e.dataset.part))).toEqual(['rule','truthTable','example','commonMistake','code']);
  expect(await lesson.locator('[data-part] h3').allInnerTexts()).toEqual(['Rule','Truth table','Example','Common mistake','In code']);
  await expect(lesson.locator('[data-part="rule"] p')).toHaveText('SERVER RULE TEXT');
  await expect(lesson.locator('[data-part="example"] p')).toHaveText('SERVER EXAMPLE');
  await expect(lesson.locator('[data-part="commonMistake"] p')).toHaveText('SERVER MISTAKE TEXT');
  // A real table: caption and column headers for screen readers, T/F cells read as true/false, result column bold.
  const table=lesson.getByTestId('truth-table');
  await expect(table.locator('caption')).toHaveText('Truth table for ¬p');
  await expect(table.getByRole('columnheader')).toHaveText(['p','¬p']);
  expect(await table.locator('thead th').evaluateAll(els=>els.map(e=>e.getAttribute('scope')))).toEqual(['col','col']);
  await expect(table.locator('tbody tr')).toHaveCount(2);
  expect(await table.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.querySelector('[aria-hidden="true"]').textContent)))).toEqual([['T','F'],['F','T']]);
  expect(await table.locator('tbody td .sr-only').allTextContents()).toEqual(['true','false','false','true']);
  const weights=await table.locator('tbody tr:first-child td, thead th').evaluateAll(els=>els.map(e=>[e.dataset.result==='true',Number(getComputedStyle(e).fontWeight)]));
  for(const [result,weight] of weights) expect(result?weight>=700:weight<700).toBe(true);
  // Readable on a phone: the page itself never scrolls sideways.
  await after.setViewportSize({width:360,height:740});
  expect(await after.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await after.setViewportSize({width:1280,height:900});
  await after.goto(`${root}/exercises/x1`);
  await expect(after.getByTestId('lesson-negation')).toBeVisible();
  await expect(after.getByTestId('lesson-negation')).not.toHaveAttribute('open','');
  expect(errors).toEqual([]);
});

test('the dashboard step tracker highlights the current step, and the guide card links to the guide',async({page})=>{
  const cases=[[{},'pretest'],[{pretest:true},'practice'],[{pretest:true,posttest:true},null]];   // no Tasks step (CTA removed 2026-12-05)
  for(const [state,current] of cases){
    const tab=await page.context().newPage();
    await mock(tab,state);
    await tab.goto(`${root}/app`);
    const journey=tab.getByTestId('journey');
    await expect(journey.locator('li')).toHaveCount(4);
    await expect(tab.getByTestId('journey-questionnaire')).toHaveCount(0);   // done on paper
    await expect(tab.getByTestId('journey-tasks')).toHaveCount(0);
    if(current)await expect(journey.locator('[aria-current="step"]')).toHaveAttribute('data-testid',`journey-${current}`);
    else{await expect(journey.locator('[aria-current="step"]')).toHaveCount(0);await expect(journey.locator('[data-state="done"]')).toHaveCount(4);}
    await expect(tab.getByTestId('journey-consent')).toHaveAttribute('data-state','done');
    await tab.close();
  }
  await mock(page);
  await page.goto(`${root}/app`);
  await page.getByTestId('guide-card').getByRole('link',{name:'Read the guide'}).click();
  await expect(page).toHaveURL(/\/guide$/);
});
