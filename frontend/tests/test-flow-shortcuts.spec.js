import {test,expect} from '@playwright/test';
// Mocked API only. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
// Shortcuts through the study flow: pre-test results -> post-test, Home -> post-test (no CTA step, removed 2026-12-05);
// and the larger text on test screens.
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const ex=(id,targetConnective,difficultyLevel)=>({exerciseId:id,targetConnective,difficultyLevel,formulaTex:'p',variableAssignment:{p:true},intermediateSteps:[]});
const library=[ex('n1','negation',1),ex('n3','negation',3),ex('c1','conjunction',1),ex('c2','conjunction',2),ex('c3','conjunction',3),ex('i2','implication',2)];
const sets=[{id:'pre-v5',kind:'pretest',count:15},{id:'post-v5',kind:'posttest',count:15}];
const dashboard=(tests,nextAction)=>({fullName:'Pat Cruz',practiceOpen:true,focus:null,needsAttention:[],nextAction,
  summary:{mastered:0,total:5,practiced:0,tests}});

async function mock(page,{dash}={}){
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/tests/sessions/s-pre/results')return route.fulfill({json:{sessionId:'s-pre',kind:'pretest',status:'submitted',correct:9,total:15}});
    if(path==='/tests/focus')return route.fulfill({json:{status:'available',areas:[]}});
    if(path==='/tests/sets')return route.fulfill({json:{testSets:sets,posttestLocked:false}});
    if(path==='/tests/active')return route.fulfill({json:{sessionId:null}});
    if(path==='/tests/sessions/s-run')return route.fulfill({json:{sessionId:'s-run',kind:'pretest',status:'in-progress',
      exercises:[{exerciseId:'e1',formula:'(p ∧ q) → r',variableAssignment:{p:true,q:false,r:true},intermediateSteps:[{operationPath:'/left',formula:'p ∧ q'}]}]}});
    if(path==='/dashboard')return route.fulfill({json:dash});
    if(path==='/tests/sessions/s-three')return route.fulfill({json:{sessionId:'s-three',kind:'posttest',status:'in-progress',exercises:['p','q','r'].map((v,i)=>
      ({exerciseId:`t${i}`,formula:`¬${v}`,variableAssignment:{[v]:true},intermediateSteps:[]}))}});
    if(path==='/exercises')return route.fulfill({json:{exercises:library}});
    return route.abort();
  });
  return errors;
}

test('pre-test results offer the post-test at the top, and it opens the post-test guide directly',async({page})=>{
  const errors=await mock(page);
  await page.goto(`${root}/tests/sessions/s-pre/results`);
  const take=page.getByTestId('take-posttest');
  await expect(take).toBeInViewport();
  await take.click();
  await expect(page).toHaveURL(/\/tests\?start=posttest$/);
  await expect(page.getByTestId('pre-test-guide')).toBeVisible();
  await expect(page.getByTestId('test-set-pretest')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Home: after the pre-test a post-test button sits beside the main action; after the post-test there is no CTA step',async({page})=>{
  let errors=await mock(page,{dash:dashboard({pretest:true,posttest:false},{action:'start-practice',to:'/exercises'})});
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('main-action')).toContainText('Start practicing');
  await expect(page.getByTestId('home-take-posttest')).toHaveAttribute('href','/tests?start=posttest');
  await expect(page.getByTestId('home-take-posttest')).toBeInViewport();
  expect(errors).toEqual([]);

  await page.unrouteAll();
  errors=await mock(page,{dash:dashboard({pretest:true,posttest:true},{action:'view-progress',to:'/progress'})});
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('main-action')).not.toContainText('CTA');
  await expect(page.getByTestId('main-action')).toHaveAttribute('href','/progress');
  await expect(page.getByTestId('home-take-posttest')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('test questions use smaller but still readable text (reduced 2026-11-26, compact 2026-12-04)',async({page})=>{
  const errors=await mock(page);
  await page.goto(`${root}/tests/sessions/s-run`);
  const size=selector=>page.locator(selector).first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
  expect(await size('[data-testid="test-formula"]')).toBeGreaterThanOrEqual(24);
  expect(await size('.answer-choice')).toBeGreaterThanOrEqual(16);
  expect(await size('.answer-group legend')).toBeGreaterThanOrEqual(15);
  // True is green and False red; tap targets stay at least 44 px tall.
  const look=selector=>page.locator(selector).first().evaluate(el=>({color:getComputedStyle(el).color,height:el.offsetHeight}));
  const yes=await look('.answer-choice.is-true'),no=await look('.answer-choice.is-false');
  expect(yes.color).toBe('rgb(33, 77, 62)');expect(no.color).toBe('rgb(140, 48, 34)');
  expect(yes.height).toBeGreaterThanOrEqual(44);   // layout height, not affected by the entrance animation
  // Side by side (2026-12-05): True on the left, False on the right, on the same row, compact.
  const box=selector=>page.locator(selector).first().evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:el.offsetWidth};});
  const t=await box('.answer-choice.is-true'),f=await box('.answer-choice.is-false');
  expect(Math.abs(t.y-f.y)).toBeLessThan(1);expect(t.x).toBeLessThan(f.x);expect(t.w).toBeLessThanOrEqual(150);
  await page.setViewportSize({width:360,height:740});   // still one row on a small phone
  const t2=await box('.answer-choice.is-true'),f2=await box('.answer-choice.is-false');
  expect(Math.abs(t2.y-f2.y)).toBeLessThan(1);
  if(process.env.TEST_SCREENSHOT)await page.screenshot({path:process.env.TEST_SCREENSHOT,fullPage:true});
  expect(errors).toEqual([]);
});

test('a missed question answered from the review screen offers the next missed question, then the review',async({page})=>{
  const errors=await mock(page);
  await page.goto(`${root}/tests/sessions/s-three`);
  const pick=i=>page.locator(`input[name="${i}:final"][value="false"]`).check({force:true});
  await pick(0);                                                     // answer 1, skip 2 and 3
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Review answers'}).click();
  await expect(page.getByTestId('unanswered')).toBeVisible();
  await page.getByTestId('review-2').getByRole('button').click();
  await expect(page.getByTestId('question-counter')).toHaveText(/Question 2/);
  await expect(page.getByTestId('missed-shortcut')).toHaveCount(0);  // not until it is answered
  await pick(1);
  await expect(page.getByTestId('missed-shortcut')).toBeVisible();
  await expect(page.getByTestId('next-missed')).toBeInViewport();   // no scrolling needed
  if(process.env.SHOT_DIR)await page.screenshot({path:`${process.env.SHOT_DIR}/missed-shortcut.png`});
  await page.getByTestId('next-missed').click();
  await expect(page.getByTestId('question-counter')).toHaveText(/Question 3/);
  await pick(2);
  await expect(page.getByTestId('next-missed')).toHaveCount(0);      // none left: only Back to review
  await page.getByTestId('back-to-review').click();
  await expect(page.getByTestId('all-answered')).toBeVisible();
  expect(errors).toEqual([]);
});

test('normal Next/Back navigation shows no shortcut',async({page})=>{
  const errors=await mock(page);
  await page.goto(`${root}/tests/sessions/s-three`);
  await page.locator('input[name="0:final"][value="true"]').check({force:true});
  await expect(page.getByTestId('missed-shortcut')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the practice library filters by lesson and by level',async({page})=>{
  const errors=await mock(page);
  await page.goto(`${root}/exercises`);
  const filters=page.getByTestId('library-filters'),cards=page.locator('a[href^="/exercises/"]');
  await expect(filters.getByTestId('filter-lesson').getByRole('button')).toHaveCount(6);   // All + 5 lessons
  await expect(filters.getByTestId('filter-level').getByRole('button')).toHaveText(['All levels','Warm-up','Standard','Challenge']);
  await expect(cards).toHaveCount(6);
  await filters.getByRole('button',{name:/^And/}).click();
  await expect(page).toHaveURL(/connective=conjunction/);
  await expect(cards).toHaveCount(3);
  if(process.env.SHOT_DIR)await page.screenshot({path:`${process.env.SHOT_DIR}/library-filters.png`});
  await filters.getByRole('button',{name:'Challenge'}).click();
  await expect(page).toHaveURL(/connective=conjunction.*level=3|level=3.*connective=conjunction/);
  await expect(cards).toHaveCount(1);
  await expect(filters.getByRole('button',{name:'Challenge'})).toHaveAttribute('aria-pressed','true');
  await filters.getByRole('button',{name:'All lessons'}).click();
  await expect(cards).toHaveCount(2);                                // every lesson, still Challenge
  await filters.getByRole('button',{name:'All levels'}).click();
  await expect(cards).toHaveCount(6);
  expect(errors).toEqual([]);
});

test('consent: the information and a single I agree button come first; agreeing opens Home',async({page})=>{
  const errors=[],posts=[];page.on('pageerror',e=>errors.push(e.message));
  const section=fields=>Object.fromEntries(fields.map(f=>[f,`${f} text`]));
  const document={version:'consent-v3',hash:'h3',content:{
    researchConsent:{...section(['purpose','procedures','risksAndBenefits','voluntaryParticipation','withdrawal','contact']),title:'Research consent: test study'},
    privacyAcknowledgment:{...section(['dataCollected','dataUse','accessAndSharing','retention','withdrawalAndDeletion','aiProcessing','contact']),title:'Privacy test'}}};
  let accepted=false;
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');
    if(path==='/research/consent'&&route.request().method()==='POST'){posts.push(route.request().postDataJSON());accepted=true;return route.fulfill({status:201,json:{accepted:true}});}
    if(path==='/research/consent')return route.fulfill({json:{required:true,accepted,document,acceptedAt:accepted?'2026-11-26T01:00:00.000Z':null}});
    if(path==='/dashboard')return route.fulfill({json:dashboard({pretest:false,posttest:false},{action:'take-pretest',to:'/tests'})});
    return route.abort();
  });
  await page.goto(`${root}/app`);
  await expect(page).toHaveURL(/\/consent$/);
  await expect(page.getByRole('heading',{name:'Research consent',exact:true})).toBeVisible();
  await expect(page.getByText('purpose text')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Decline/})).toHaveCount(0);
  await expect(page.getByTestId('consent-agree')).toContainText('18 years of age or older');
  if(process.env.SHOT_DIR)await page.screenshot({path:`${process.env.SHOT_DIR}/consent.png`,fullPage:true});
  await page.getByRole('button',{name:'I agree',exact:true}).click();
  await expect(page).toHaveURL(/\/app$/);
  expect(posts).toEqual([{researchConsent:true,privacyAcknowledged:true,version:'consent-v3',documentHash:'h3'}]);
  await expect(page.getByTestId('journey').locator('li')).toHaveCount(4);
  expect(errors).toEqual([]);
});
