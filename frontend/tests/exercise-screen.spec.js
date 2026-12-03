import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/exercise-screen.spec.js
// The practice exercise screen: symbol tooltips, value chips, one step at a time, large buttons,
// feedback order after a wrong answer, the split glossary, and the guided demo storing nothing.
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const stepTex=String.raw`\left(\mathrm{p} \rightarrow \mathrm{q}\right)`;
const view=id=>({exerciseId:id,version:'v',targetConnective:'conjunction',difficultyLevel:3,variableAssignment:{p:true,q:false,r:true},
  formulaTex:String.raw`\left(${stepTex} \land \mathrm{r}\right)`,intermediateSteps:[{operationPath:'/left',formulaTex:stepTex}]});
const mastery={scoredCount:1,correctCount:0,accuracy:0,sufficientEvidence:false,mastered:false};
const cards=['negation','conjunction','disjunction','implication','biconditional'].map(operation=>({operation,formula:'p',rule:`SERVER MEANING ${operation}`,truthTable:{columns:['p'],rows:[[true]]},example:'e',mistakeLabel:'Common mistake',commonMistake:'m',code:'c'}));
const demo={demo:true,recorded:false,exercise:{...view('demo'),exerciseId:'demo'},answers:{'/left':false,final:false},
  explanations:{'/left':'SERVER DEMO WHY STEP 1','final':'SERVER DEMO WHY FINAL'}};

async function mock(page,{pretest=true}={}){
  const requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace(/^.*\/api\/v1/,''),method=route.request().method();requests.push(`${method} ${path}`);
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(/^\/(exercises|attempts)/.test(path)&&!pretest)return route.fulfill({status:409,json:{error:{code:'PRETEST_REQUIRED',message:'Practice opens after the pre-test.'}}});
    if(path==='/exercises/lessons')return route.fulfill({json:{cards}});
    if(path==='/exercises/demo')return route.fulfill({json:demo});
    if(path==='/exercises')return route.fulfill({json:{exercises:[view('x1'),view('x2')]}});
    if(path==='/exercises/x1')return route.fulfill({json:view('x1')});
    if(path==='/exercises/x1/attempts')return route.fulfill({status:201,json:{attemptId:'a1',exerciseId:'x1',isCorrect:false,targetConnective:'conjunction',difficultyLevel:3,currentDifficulty:3,mastery,remediation:{action:'retry',profile:null}}});
    if(path==='/attempts/a1/diagnostics')return route.fulfill({json:{attemptId:'a1',isCorrect:false,correctValue:false,
      violations:[{violationIdentifier:'IMP_COUNTEREXAMPLE_ACCEPTED',evidence:{operationPath:'/left',expectedValue:false,observedValue:true}}]}});
    if(path==='/attempts/a1/explanation')return route.fulfill({json:{status:'generated',explanation:'AI EXPLANATION TEXT'}});
    if(path==='/attempts/a1/about-formula')return route.fulfill({json:{status:'unavailable'}});
    // x3: the final value is right but step 1 is wrong (the evaluator's "Correct with an AI explanation" case).
    if(path==='/exercises/x3')return route.fulfill({json:view('x3')});
    if(path==='/exercises/x3/attempts')return route.fulfill({status:201,json:{attemptId:'a3',exerciseId:'x3',isCorrect:true,hasStepErrors:true,targetConnective:'conjunction',difficultyLevel:3,currentDifficulty:3,mastery,remediation:{action:'advance',profile:null}}});
    if(path==='/attempts/a3/diagnostics')return route.fulfill({json:{attemptId:'a3',isCorrect:true,correctValue:false,
      violations:[{violationIdentifier:'IMP_COUNTEREXAMPLE_ACCEPTED',evidence:{operationPath:'/left',expectedValue:false,observedValue:true}}]}});
    if(path==='/attempts/a3/explanation')return route.fulfill({json:{status:'generated',explanation:'AI STEP EXPLANATION'}});
    if(path==='/attempts/a3/about-formula')return route.fulfill({json:{status:'unavailable'}});
    if(path==='/tests/sessions/s1')return route.fulfill({json:{sessionId:'s1',testSetId:'pretest-v3',kind:'pretest',status:'in-progress',exercises:[{exerciseId:'t1',formula:'¬(p↔q)',variableAssignment:{p:true,q:true},intermediateSteps:[]}]}});
    return route.abort();
  });
  return {requests,errors};
}

test('symbols have names and tooltips, values are coloured chips, and steps come one at a time with that part highlighted',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/exercises/x1`);
  const formula=page.getByTestId('exercise-formula');
  await expect(formula.locator('[data-symbol="implication"]').first()).toHaveAttribute('title','→ (if … then)');
  await expect(formula.locator('[data-symbol="conjunction"]').first()).toHaveAttribute('title','∧ (and)');
  await expect(formula.getByTestId('symbol-legend')).toContainText('∧ (and)');
  await expect(formula.getByTestId('symbol-legend')).toContainText('→ (if … then)');
  await expect(page.getByTestId('value-p')).toHaveText('p = TRUE');
  await expect(page.getByTestId('value-p')).toHaveClass(/is-true/);
  await expect(page.getByTestId('value-q')).toHaveText('q = FALSE');
  await expect(page.getByTestId('value-q')).toHaveClass(/is-false/);
  expect(await page.getByTestId('value-q').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(254, 226, 226)');
  // Step 1 of 2, with p → q highlighted in the formula; only the current step's buttons exist.
  await expect(page.getByTestId('step-counter')).toHaveText('Step 1 of 2');
  await expect(page.getByTestId('current-step')).toContainText('what is the value of');
  await expect(formula.locator('.underline, [style*="border-bottom"], .katex .underline')).not.toHaveCount(0);
  await expect(page.locator('input[type="radio"]')).toHaveCount(2);
  const trueButton=page.getByTestId('current-step').locator('label').filter({hasText:'True'});
  expect((await trueButton.boundingBox()).height).toBeGreaterThanOrEqual(60);
  await expect(page.getByTestId('practice-step-note')).toContainText('If you get a step wrong, the system can see exactly where');
  await expect(page.getByRole('button',{name:'Check answer'})).toHaveCount(0);
  await page.getByRole('button',{name:'Next step'}).click();
  await expect(page.getByTestId('step-counter')).toHaveText('Step 2 of 2');
  await expect(page.getByTestId('current-step')).toContainText('final answer: what is the value of the whole statement?');
  // Every step must be answered before checking: the first unanswered step comes back.
  await page.keyboard.press('f');
  await page.getByRole('button',{name:'Check answer'}).click();
  await expect(page.getByTestId('answer-every-step')).toBeVisible();
  await expect(page.getByTestId('step-counter')).toHaveText('Step 1 of 2');
  expect(errors).toEqual([]);
});

test('after a wrong answer: the wrong step, its correct value, the explanation, then Next exercise',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/exercises/x1`);
  await page.getByTestId('current-step').locator('label').filter({hasText:'True'}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.keyboard.press('t');
  await page.getByRole('button',{name:'Check answer'}).click();
  const wrong=page.getByTestId('wrong-step'),correct=page.getByTestId('correct-value'),explanation=page.getByTestId('explanation'),next=page.getByTestId('next-exercise');
  await expect(wrong).toContainText('Step 1 was not right:');
  await expect(correct).toHaveText('The correct value is FALSE.');
  await expect(explanation).toHaveText('AI EXPLANATION TEXT');
  await expect(next).toHaveAttribute('href','/exercises/x2');
  const order=await page.evaluate(()=>['wrong-step','correct-value','explanation','next-exercise'].map(id=>document.querySelector(`[data-testid="${id}"]`))
    .every((el,i,all)=>i===0||all[i-1].compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING));
  expect(order).toBe(true);
  expect(requests).toContain('POST /exercises/x1/attempts');
  expect(errors).toEqual([]);
});

// Evaluator fix (2026-11-30): never a bare "Correct" next to an explanation of a mistake.
test('a right final answer reached through a wrong step is not labelled plain Correct',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/exercises/x3`);
  await page.getByTestId('current-step').locator('label').filter({hasText:'True'}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.keyboard.press('f');
  await page.getByRole('button',{name:'Check answer'}).click();
  const dialog=page.getByTestId('result');
  await expect(dialog.getByTestId('verdict')).toHaveText('Final answer correct, but a step is wrong');
  await expect(dialog.getByTestId('wrong-step')).toContainText('Step 1 was not right:');
  await expect(dialog.getByTestId('explanation')).toHaveText('AI STEP EXPLANATION');
  await expect(dialog).toContainText('What went wrong in my steps?');
  await expect(dialog).not.toContainText('Why was I wrong?');
  await dialog.getByTestId('close-result').click();
  await expect(page.getByTestId('next-step')).toContainText('Your final answer is right, but one of your steps is wrong.');
  expect(errors).toEqual([]);
});

// Evaluator feedback (2026-12-01): a short pop-in on each new step, soft card shadows, and a
// "Reduce motion" setting (Profile) that, like the device setting, turns the animation off.
test('new steps pop in, cards have depth, and Reduce motion turns the animation off',async({page})=>{
  const {errors}=await mock(page);
  const anim=()=>page.getByTestId('current-step').evaluate(el=>getComputedStyle(el).animationName);
  await page.goto(`${root}/exercises/x1`);
  expect(await anim()).toBe('pop-in');
  await page.getByRole('button',{name:'Next step'}).click();
  expect(await anim()).toBe('pop-in');
  expect(await page.getByTestId('current-step').evaluate(el=>el.closest('section').classList.contains('pop-card'))).toBe(false);
  expect(await page.locator('section.rounded-2xl.bg-white').first().evaluate(el=>getComputedStyle(el).boxShadow)).not.toBe('none');
  await page.route('**/api/v1/profile',route=>route.fulfill({json:{email:'preview@example.test',fullName:'Ana',schoolSection:null}}));
  await page.goto(`${root}/profile`);
  await page.getByTestId('display-settings').getByLabel(/Reduce motion/).check();
  await page.goto(`${root}/exercises/x1`);
  expect(await anim()).toBe('none');
  await expect(page.getByTestId('step-counter')).toHaveText('Step 1 of 2');
  expect(errors).toEqual([]);
});

test('the device reduced-motion setting also turns the pop-in off',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await mock(page);
  await page.goto(`${root}/exercises/x1`);
  expect(await page.getByTestId('current-step').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
});

test('the result and explanation open in a pop-up that can be closed and reopened',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/exercises/x1`);
  await page.getByTestId('current-step').locator('label').filter({hasText:'True'}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.keyboard.press('t');
  await page.getByRole('button',{name:'Check answer'}).click();
  const dialog=page.getByRole('dialog',{name:'Not quite right'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('explanation')).toHaveText('AI EXPLANATION TEXT');
  if(process.env.RESULT_SCREENSHOT)await page.screenshot({path:process.env.RESULT_SCREENSHOT});
  await dialog.getByTestId('close-result').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Your next step')).toBeVisible();
  await page.getByTestId('show-result').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test('the glossary is split: tests get symbols and readings only; practice adds meanings from the server',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/tests/sessions/s1`);
  await page.getByRole('button',{name:'Open notation glossary'}).click();
  const testGlossary=page.getByTestId('glossary');
  await expect(testGlossary.getByTestId('operations-table').locator('tbody tr')).toHaveCount(5);
  await expect(testGlossary.getByTestId('glossary-meanings')).toHaveCount(0);
  expect(await testGlossary.innerText()).not.toMatch(/only when|at least one|same value|SERVER MEANING/i);
  await expect(testGlossary.getByRole('button',{name:'Back to my test'})).toBeVisible();
  expect(requests).not.toContain('GET /exercises/lessons');
  await page.goto(`${root}/exercises/x1`);
  await page.getByRole('button',{name:'Open notation glossary'}).click();
  const practiceGlossary=page.getByTestId('glossary');
  await expect(practiceGlossary.getByTestId('glossary-meanings')).toContainText('SERVER MEANING implication');
  expect(errors).toEqual([]);
});

test('the guided demo explains each field and stores nothing: no POST, no draft, nothing counted',async({page})=>{
  const {requests,errors}=await mock(page);
  await page.goto(`${root}/exercises`);
  await page.getByTestId('demo-link').click();
  await expect(page).toHaveURL(/\/practice\/demo$/);
  await expect(page.getByTestId('demo-not-saved')).toHaveText('This is a demo: nothing here is saved or counted.');
  for(const field of ['formula','values','steps','buttons','check'])await expect(page.getByTestId(`demo-note-${field}`)).toBeVisible();
  const storage=await page.evaluate(()=>JSON.stringify(Object.entries(sessionStorage).filter(([k])=>k!=='logic-lab-session')));
  await page.getByTestId('current-step').locator('label').filter({hasText:'True'}).click();   // wrong: p → q is false here
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByTestId('current-step').locator('label').filter({hasText:'False'}).click();
  await page.getByRole('button',{name:'Check answer'}).click();
  await expect(page.getByTestId('wrong-step')).toContainText('Step 1 was not right:');
  await expect(page.getByTestId('correct-value')).toHaveText('The correct value is FALSE.');
  await expect(page.getByTestId('explanation')).toHaveText('SERVER DEMO WHY STEP 1');
  await expect(page.getByTestId('demo-note-feedback')).toBeVisible();
  await expect(page.getByTestId('next-exercise')).toHaveAttribute('href','/exercises');
  expect(requests.filter(r=>!r.startsWith('GET '))).toEqual([]);
  expect(requests.filter(r=>/attempts/.test(r))).toEqual([]);
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(sessionStorage).filter(([k])=>k!=='logic-lab-session')))).toBe(storage);
  // Right answers: a correct message, still nothing sent.
  await page.getByRole('button',{name:'Previous step'}).click();
  await page.keyboard.press('f');
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByRole('button',{name:'Check answer'}).click();
  await expect(page.getByTestId('demo-result')).toContainText('Correct.');
  expect(requests.filter(r=>!r.startsWith('GET '))).toEqual([]);
  expect(errors).toEqual([]);
});

test('before the pre-test the demo is locked like the rest of practice',async({page})=>{
  await mock(page,{pretest:false});
  await page.goto(`${root}/practice/demo`);
  await expect(page.getByTestId('practice-locked')).toBeVisible();
  await expect(page.getByTestId('current-step')).toHaveCount(0);
});
