import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/english-reading.spec.js
// The English reading of each formula (adviser request 2026-11-26), display only: under the
// symbols, then the values as a sentence, on a test question and on a practice exercise.
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds,sub:'english-student'})).toString('base64url')}.test`;
const SESSION='20000000-0000-4000-8000-000000000026';
// Payloads as the server builds them (testItemView / exerciseView).
const session={sessionId:SESSION,testSetId:'pretest-v5',kind:'pretest',status:'in-progress',exercises:[
  {exerciseId:'q1',formula:'(p→q)→r',english:'if (if p, then q), then r',variableAssignment:{p:false,q:true,r:false},
    intermediateSteps:[{operationPath:'/left',formula:'(p → q)',english:'(if p, then q)'}]},
  {exerciseId:'q2',formula:'p -> q',english:'if p, then q',variableAssignment:{p:true,q:false},intermediateSteps:[]}]};
const stepTex=String.raw`\left(\mathrm{p} \land \mathrm{q}\right)`;
const exercise={exerciseId:'x1',version:'v',targetConnective:'disjunction',difficultyLevel:3,variableAssignment:{p:true,q:false,r:true},
  formulaTex:String.raw`\left(${stepTex} \lor \mathrm{r}\right)`,english:'(p and q) or r, or both',
  intermediateSteps:[{operationPath:'/left',formulaTex:stepTex,english:'(p and q)'}]};

async function mock(page){
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'english@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path===`/tests/sessions/${SESSION}`)return route.fulfill({json:session});
    if(path==='/exercises/lessons')return route.fulfill({json:{cards:[]}});
    if(path==='/exercises')return route.fulfill({json:{exercises:[exercise]}});
    if(path==='/exercises/x1')return route.fulfill({json:exercise});
    return route.abort();
  });
  return {errors};
}

test('a test question shows the English reading under the symbols and steps in English and no values sentence',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/tests/sessions/${SESSION}`);
  const question=page.getByTestId('test-question');
  await expect(question.getByTestId('test-formula')).toContainText('(p→q)→r');
  await expect(question.getByTestId('english-reading')).toHaveText('if (if p, then q), then r');
  // Tests show the value chips only, no "p is false, q is true…" sentence (author decision 2026-11-26).
  await expect(question.getByTestId('value-sentence')).toHaveCount(0);
  await expect(question.getByTestId('value-p')).toHaveText('p = FALSE');
  await expect(question.locator('legend').first()).toHaveText('Step 1: (p → q) — (if p, then q)');
  // English line sits under the symbol line.
  const y=async id=>(await question.getByTestId(id).boundingBox()).y;
  expect(await y('english-reading')).toBeGreaterThan(await y('test-formula'));
  await page.locator('input[name="0:/left"][value="true"]').check({force:true});
  await page.locator('input[name="0:final"][value="false"]').check({force:true});
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(question.getByTestId('english-reading')).toHaveText('if p, then q');
  await expect(question.getByTestId('value-sentence')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a practice exercise shows the English reading, the values as a sentence, and the step in English',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/exercises/x1`);
  await expect(page.getByTestId('english-reading')).toHaveText('(p and q) or r, or both');
  await expect(page.getByTestId('value-sentence')).toHaveText('p is true, q is false, and r is true.');
  await expect(page.getByTestId('value-p')).toHaveText('p = TRUE');
  await expect(page.getByTestId('step-english')).toHaveText(' — (p and q)');
  await expect(page.getByTestId('current-step')).toContainText('— (p and q)?');
  expect(errors).toEqual([]);
});
