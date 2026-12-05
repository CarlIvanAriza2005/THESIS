import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/focus.spec.js
// "Where to focus" after the pre-test: counts and mistake codes only, weakest first (server order).
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const areas=[
  {operation:'implication',correct:0,total:3,mistake:'IMP_COUNTEREXAMPLE_ACCEPTED'},
  {operation:'negation',correct:1,total:3,mistake:'NEG_TRUE_NOT_INVERTED'},
  {operation:'conjunction',correct:2,total:3,mistake:null},
  {operation:'disjunction',correct:3,total:3,mistake:null},
  {operation:'biconditional',correct:3,total:3,mistake:null},
];
const results=kind=>({sessionId:`s-${kind}`,testSetId:`${kind}-v2`,kind,status:'submitted',correct:11,total:15,submittedAt:'2026-11-24T08:00:00.000Z'});
const card=(id,targetConnective)=>({exerciseId:id,targetConnective,difficultyLevel:2,formulaTex:'p',variableAssignment:{p:true},intermediateSteps:[]});
const dashboard=focus=>({fullName:'Pat Cruz',practiceOpen:true,focus,needsAttention:[],nextAction:{action:'start-practice',label:'Start practicing',to:'/exercises'},
  summary:{mastered:0,total:5,practiced:0,tests:{pretest:true,posttest:focus===null}}});

async function mock(page,{focus=areas,dash=areas}={}){
  const requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace(/^.*\/api\/v1/,'');requests.push(path+url.search);
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/tests/sessions/s-pretest/results')return route.fulfill({json:results('pretest')});
    if(path==='/tests/sessions/s-posttest/results')return route.fulfill({json:results('posttest')});
    if(path==='/tests/focus')return route.fulfill({json:{status:'available',areas:focus}});
    if(path==='/dashboard')return route.fulfill({json:dashboard(dash)});
    if(path==='/exercises')return route.fulfill({json:{exercises:[card('imp-a','implication'),card('imp-b','implication'),card('and-a','conjunction')]}});
    if(path==='/exercises/focus')return route.fulfill({json:{operation:'implication',mistake:'IMP_COUNTEREXAMPLE_ACCEPTED',exercises:[{exerciseId:'imp-b',difficultyLevel:2}]}});
    return route.abort();
  });
  return {requests,errors};
}

test('pre-test results show Where to focus: weakest first, counts, slips in plain words, Practice this links',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/tests/sessions/s-pretest/results`);
  const focus=page.getByTestId('focus-areas');
  await expect(focus.getByRole('heading',{name:'Where to focus'})).toBeVisible();
  await expect(focus.locator('li')).toHaveCount(5);
  expect(await focus.locator('li').evaluateAll(items=>items.map(li=>li.dataset.testid))).toEqual(areas.map(a=>`focus-${a.operation}`));
  const imp=page.getByTestId('focus-implication');
  await expect(imp).toContainText('If … then (→)');
  await expect(imp).toContainText('0 of 3 correct');   // 15-item forms: 3 per operation
  await expect(imp).toContainText('Most common slip: With →, answering true when the "if" part is true and the "then" part is false.');
  await expect(imp.getByRole('link',{name:'Practice this: If … then (→)'})).toHaveAttribute('href','/exercises?connective=implication&focus=IMP_COUNTEREXAMPLE_ACCEPTED');
  await expect(page.getByTestId('focus-conjunction')).not.toContainText('Most common slip');
  await expect(page.getByTestId('focus-conjunction').getByRole('link')).toHaveAttribute('href','/exercises?connective=conjunction');
  // Only the summary was requested, never the pre-test items.
  expect(requests.filter(r=>r.startsWith('/tests/sessions/s-pretest')&&!r.endsWith('/results'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('post-test results are unchanged: no Where to focus, no focus request',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/tests/sessions/s-posttest/results`);
  await expect(page.getByRole('heading',{name:'11 / 15 correct'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Continue to CTA tasks'})).toHaveCount(0);   // CTA removed 2026-12-05
  await expect(page.getByTestId('focus-areas')).toHaveCount(0);
  expect(requests).not.toContain('/tests/focus');
  expect(errors).toEqual([]);
});

test('the dashboard shows the focus areas until the post-test, then not',async({page})=>{
  await mock(page);
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('focus-areas').locator('li').first()).toHaveAttribute('data-testid','focus-implication');
  await page.unrouteAll({behavior:'ignoreErrors'});
  await mock(page,{dash:null});
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('greeting')).toBeVisible();
  await expect(page.getByTestId('focus-areas')).toHaveCount(0);
});

test('Practice this: suggested questions first and marked; every question and operation stays available',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/exercises?connective=implication&focus=IMP_COUNTEREXAMPLE_ACCEPTED`);
  await expect(page.getByTestId('focus-suggested')).toBeVisible();
  const cards=page.locator('main a[href^="/exercises/"]');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toHaveAttribute('href','/exercises/imp-b');
  await expect(cards.first().getByTestId('suggested-badge')).toHaveText('Suggested for you');
  await expect(cards.nth(1).getByTestId('suggested-badge')).toHaveCount(0);
  expect(requests).toContain('/exercises/focus?operation=implication&mistake=IMP_COUNTEREXAMPLE_ACCEPTED');
  await page.getByTestId('show-all-practice').click();
  await expect(page).toHaveURL(/\/exercises$/);
  await expect(cards).toHaveCount(3);
  await expect(page.getByTestId('suggested-badge')).toHaveCount(0);
  expect(errors).toEqual([]);
});
