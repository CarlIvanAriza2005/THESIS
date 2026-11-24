import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/practice-lock.spec.js
// Practice opens after the pre-test: the server answers 409 PRETEST_REQUIRED and the pages explain it.
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const locked={status:409,json:{error:{code:'PRETEST_REQUIRED',message:'Practice opens after the pre-test.'}}};
const dashboard=open=>({fullName:'Pat Cruz',practiceOpen:open,needsAttention:[],
  nextAction:open?{action:'start-practice',label:'Start practicing',to:'/exercises?connective=negation'}:{action:'take-pretest',label:'Take the pre-test',to:'/tests'},
  summary:{mastered:0,total:5,practiced:0,tests:{pretest:open,posttest:false}}});
const exercise={exerciseId:'e-1',targetConnective:'negation',difficultyLevel:2,formulaTex:'\\neg p',variableAssignment:{p:true},intermediateSteps:[]};

async function mock(page,open){
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');requests.push(path);
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/dashboard')return route.fulfill({json:dashboard(open)});
    if(/^\/(exercises|attempts|study-plan|progress\/history)/.test(path)){
      if(!open)return route.fulfill(locked);
      if(path==='/exercises')return route.fulfill({json:{exercises:[exercise]}});
      if(path==='/exercises/e-1')return route.fulfill({json:exercise});
    }
    return route.abort();
  });
  return {errors,requests};
}

test('before the pre-test: the dashboard and the Learn page say practice opens after the pre-test',async({page})=>{
  const {errors}=await mock(page,false);
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('main-action')).toHaveText(/Take the pre-test/);
  await expect(page.getByTestId('practice-locked')).toContainText('Practice opens after the pre-test.');
  await page.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Learn'}).click();
  await expect(page).toHaveURL(/\/exercises$/);
  const notice=page.getByTestId('practice-locked');
  await expect(notice).toContainText('Practice opens after the pre-test.');
  await expect(notice.getByRole('link',{name:'Go to the pre-test'})).toHaveAttribute('href','/tests');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('a[href^="/exercises/"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('before the pre-test: an exercise link shows the lock, not the exercise or the symbol meanings',async({page})=>{
  const {errors}=await mock(page,false);
  await page.goto(`${root}/exercises/e-1`);
  await expect(page.getByTestId('practice-locked')).toContainText('Practice opens after the pre-test.');
  await expect(page.getByRole('button',{name:/notation/i})).toHaveCount(0);
  await expect(page.getByTestId('exercise-formula')).toHaveCount(0);
  await page.goto(`${root}/study-plan`);
  await expect(page.getByTestId('practice-locked')).toBeVisible();
  expect(errors).toEqual([]);
});

test('after the pre-test: no lock notice, and practice loads',async({page})=>{
  const {errors}=await mock(page,true);
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('main-action')).toHaveText(/Start practicing/);
  await expect(page.getByTestId('practice-locked')).toHaveCount(0);
  await page.goto(`${root}/exercises`);
  await expect(page.locator('a[href="/exercises/e-1"]')).toBeVisible();
  await expect(page.getByTestId('practice-locked')).toHaveCount(0);
  expect(errors).toEqual([]);
});
