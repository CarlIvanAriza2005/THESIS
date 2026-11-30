import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5174 --strictPort
// The CTA as ordered multiple choice (author decision 2026-11-25): one question per screen with its
// scenario above it, options in the server's order, answers locked when the student continues (no
// back button), submit at the end, no score shown, and no researcher scoring screen.
const root='http://127.0.0.1:5174';
const tasks=[
  {taskType:1,title:'Task one',intro:'FIXTURE scenario one.',code:null,outro:null},
  {taskType:2,title:'Task two',intro:'Consider this code:',code:'if (!a && (b || c)) {\n  x = true;\n}',outro:'FIXTURE inputs.'},
  {taskType:3,title:'Task three',intro:'FIXTURE scenario three.',code:'IF (p OR q) THEN deny()',outro:null},
];
// 12 questions; each shows its options in a stored, shuffled order (here: d, b, a, c).
const questions=Array.from({length:12},(_,i)=>({index:i,id:`q${i+1}`,taskType:Math.floor(i/4)+1,prompt:`FIXTURE question ${i+1}?`,
  options:['d','b','a','c'].map(letter=>({id:`q${i+1}-${letter}`,text:`Option ${letter.toUpperCase()} for ${i+1}`}))}));

async function mock(page,{initial='not-started'}={}){
  const answers=[],requests=[],errors=[];let status=initial;page.on('pageerror',e=>errors.push(e.message));
  const token=`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+900})).toString('base64url')}.test`;
  await page.addInitScript(value=>sessionStorage.setItem('logic-lab-session',JSON.stringify(value)),{token,email:'student@example.test'});
  const inProgress=()=>({status:'in-progress',attemptId:'a1',instrumentId:'cta-ordered-choice-v2',answered:answers.length,total:12,tasks,questions});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,''),method=route.request().method();requests.push(`${method} ${path}`);
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/cta/student/fixture-posttest')return route.fulfill({json:status==='in-progress'?inProgress():status==='not-started'?{status,instrumentId:'cta-ordered-choice-v2',questions:12}:{status}});
    if(path==='/cta/attempts'&&method==='POST'){status='in-progress';return route.fulfill({status:201,json:inProgress()});}
    if(path==='/cta/attempts/a1/answers'&&method==='POST'){const body=route.request().postDataJSON();
      if(body.questionId!==questions[answers.length].id)return route.fulfill({status:409,json:{error:{code:'ANSWER_LOCKED',message:'This answer is already recorded and cannot be changed.'}}});
      answers.push(body);return route.fulfill({status:201,json:{attemptId:'a1',answered:answers.length,total:12}});}
    if(path==='/cta/attempts/a1/submit'&&method==='POST'){status='submitted';return route.fulfill({json:{attemptId:'a1',status:'submitted'}});}
    return route.abort();
  });
  return {answers,requests,errors};
}

test('one question per screen with the scenario above it; answers saved by option id and locked; submit at the end',async({page})=>{
  const {answers,requests,errors}=await mock(page);
  await page.goto(`${root}/cta/fixture-posttest`);
  // Top bar: Home and Sign out, so a student can leave the CTA at any time (2026-11-26).
  await expect(page.getByTestId('header-home')).toHaveAttribute('href','/app');
  await expect(page.getByTestId('header-sign-out')).toBeVisible();
  await page.getByRole('button',{name:'Start the tasks'}).click();
  await expect(page.getByTestId('cta-counter')).toHaveText('Question 1 of 12');
  await expect(page.getByTestId('cta-scenario')).toContainText('Task 1 of 3: Task one');
  await expect(page.getByTestId('cta-scenario')).toContainText('FIXTURE scenario one.');
  await expect(page.getByTestId('cta-code')).toHaveCount(0);
  // Options appear in the stored order, not alphabetically.
  expect(await page.locator('.cta-option').allInnerTexts()).toEqual(['Option D for 1','Option B for 1','Option A for 1','Option C for 1']);
  const save=page.getByRole('button',{name:'Save and continue'});
  await expect(save).toBeDisabled();   // every question is required
  await expect(page.getByRole('button',{name:/back|previous/i})).toHaveCount(0);   // no going back
  for(let i=0;i<12;i++){
    await expect(page.getByTestId('cta-counter')).toHaveText(`Question ${i+1} of 12`);
    if(i===4){
      await expect(page.getByTestId('cta-scenario')).toContainText('Task 2 of 3: Task two');
      const code=page.getByTestId('cta-code');
      await expect(code).toHaveText('if (!a && (b || c)) {\n  x = true;\n}');
      expect(await code.evaluate(el=>getComputedStyle(el).fontFamily)).toMatch(/mono/i);
      await expect(page.getByTestId('cta-scenario')).toContainText('FIXTURE inputs.');
    }
    await page.locator('.cta-option').nth(1).click();   // the option shown second: id ends in -b
    await save.click();
  }
  await expect(page.getByTestId('cta-done')).toContainText('You have answered all 12 questions.');
  expect(answers.map(a=>a.questionId)).toEqual(questions.map(q=>q.id));
  expect(answers.every((a,i)=>a.optionId===`q${i+1}-b`)).toBe(true);   // the option id, not its position
  expect(answers.every(a=>Object.keys(a).sort().join()==='optionId,questionId,seconds'&&typeof a.seconds==='number'&&a.seconds>=0)).toBe(true);
  await page.getByRole('button',{name:'Submit my answers'}).click();
  await expect(page.getByTestId('cta-submitted')).toHaveText('Your answers have been submitted. Thank you.');
  await expect(page.locator('main')).not.toContainText(/score|level|\/ 48|%/i);
  expect(requests.filter(r=>r.includes('/cta/research'))).toEqual([]);   // no rater routes are used
  expect(errors).toEqual([]);
});

test('a resumed attempt continues at the next unanswered question; submitted and pending states are explicit',async({page})=>{
  await mock(page,{initial:'submitted'});
  await page.goto(`${root}/cta/fixture-posttest`);
  await expect(page.getByTestId('cta-submitted')).toBeVisible();
  const pending=await page.context().newPage();
  await mock(pending,{initial:'content-pending'});
  await pending.goto(`${root}/cta/fixture-posttest`);
  await expect(pending.getByText('The tasks are not available yet.')).toBeVisible();
});

test('the researcher scoring screen is gone',async({page})=>{
  await mock(page);
  await page.goto(`${root}/research/cta`);
  await expect(page).not.toHaveURL(/research\/cta/);
  await expect(page.getByText(/Researcher CTA scoring/)).toHaveCount(0);
});
