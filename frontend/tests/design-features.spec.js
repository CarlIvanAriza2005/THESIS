import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/design-features.spec.js
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const rows=['negation','conjunction','disjunction','implication','biconditional'].map((connectiveType,i)=>({connectiveType,hasAttempts:i<2,masteryStatus:i===0?'mastered':'not-mastered',currentDifficulty:i<2?2:null,mastery:{scoredCount:i<2?5:0,correctCount:i===0?5:2,accuracy:i===0?1:i===1?0.4:null,sufficientEvidence:i<2,mastered:i===0}}));
const dashboard={fullName:'Ana Reyes',nextAction:{action:'continue-practice',label:'Continue practicing',connective:'conjunction',to:'/exercises?connective=conjunction&level=2'},
  summary:{mastered:1,total:5,practiced:2,tests:{pretest:true,posttest:false}},needsAttention:[{kind:'practice',connective:'conjunction',accuracy:0.4,to:'/exercises?connective=conjunction&level=2'}]};
const history={mistakes:[{attemptId:'att-1',submittedAt:'2026-10-21T02:00:00.000Z',targetConnective:'negation',difficultyLevel:1,formulaTex:String.raw`\neg \mathrm{p}`,variableAssignment:{p:true},studentAnswer:'true',correctValue:false,explanation:'Negation flips a true value to false.',explanationStatus:'generated',helpfulness:null}],
  remediation:[{attemptId:'att-1',submittedAt:'2026-10-21T02:00:00.000Z',targetConnective:'negation',action:'assign-practice',profile:'introductory',currentDifficulty:1}]};

async function mock(page,{signedIn=true,overrides={}}={}){
  const errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));
  if(signedIn)await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'ana@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname,key=`${req.method()} ${path.replace(/^.*\/api\/v1/,'')}`;
    calls.push({key,body:req.postDataJSON?.()});
    const table={'GET /research/consent':{required:false,accepted:false,document:null,acceptedAt:null},'GET /dashboard':dashboard,'GET /progress':{connectives:rows},
      'GET /progress/history':history,'GET /study-plan':{status:'disabled',episodes:[]},'GET /profile':{email:'ana@example.test',fullName:'Ana Reyes',schoolSection:null},
      'PUT /profile':{email:'ana@example.test',fullName:'Ana R.',schoolSection:'BSCS 1-A'},'POST /auth/register':{studentId:'s1'},'POST /auth/login':{accessToken:token(900),tokenType:'Bearer',expiresIn:900},
      'POST /attempts/att-1/explanation/rating':{attemptId:'att-1',rating:'helpful'},...overrides};
    const hit=table[key];
    if(hit===undefined)return route.abort();
    if(hit?.status&&hit?.body)return route.fulfill({status:hit.status,json:hit.body});
    return route.fulfill({status:key==='POST /auth/register'?201:200,json:hit});
  });
  return {errors,calls};
}

test('the public landing page has the five sections, sign-up actions, and a footer without placeholder details',async({page})=>{
  const {errors}=await mock(page,{signedIn:false});
  await page.goto(`${root}/`);
  await expect(page.getByTestId('hero')).toContainText('rule-based adaptive practice system with AI-assisted explanations');
  for(const id of ['what','computing','different','start'])await expect(page.locator(`#${id}`)).toBeVisible();
  await expect(page.locator('#thinking')).toHaveCount(0);   // critical-thinking section removed 2026-12-05
  await expect(page.locator('#different')).toContainText('never used in the pre-test or post-test');
  await expect(page.getByRole('link',{name:'Sign up'})).toHaveAttribute('href','/register');
  const footer=page.getByTestId('site-footer');
  await expect(footer).toContainText('Logic Lab');
  await expect(footer).not.toContainText(/Researchers:|Adviser:|Contact:/);
  expect(errors).toEqual([]);
});

test('sign-up asks for name and password confirmation, then signs in and opens the dashboard',async({page})=>{
  const {errors,calls}=await mock(page,{signedIn:false});
  await page.goto(`${root}/register`);
  await page.getByLabel('Full name').fill('Ana Reyes');
  await page.getByLabel('Email address').fill('ana@example.test');
  await page.getByLabel('Password',{exact:true}).fill('a-long-enough-password');
  await page.getByLabel('Confirm password').fill('something-else-entirely');
  await page.getByRole('button',{name:/Create account/}).click();
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.');
  expect(calls.some(c=>c.key==='POST /auth/register')).toBe(false);
  await page.getByLabel('Confirm password').fill('a-long-enough-password');
  await expect(page.getByLabel(/School or section/)).toHaveCount(0);
  await page.getByRole('button',{name:/Create account/}).click();
  await expect(page.getByTestId('greeting')).toHaveText('Welcome back, Ana!');
  expect(calls.find(c=>c.key==='POST /auth/register').body).toEqual({email:'ana@example.test',password:'a-long-enough-password',fullName:'Ana Reyes'});
  expect(errors).toEqual([]);
});

test('the dashboard shows one rule-based main action, a status line, and items needing attention',async({page})=>{
  const {errors}=await mock(page);
  await page.goto(`${root}/app`);
  await expect(page.getByTestId('status-line')).toHaveText('Got it ✓ on 1 of 5 logic operations, and practiced 2.');
  await expect(page.getByTestId('main-action')).toHaveAttribute('href','/exercises?connective=conjunction&level=2');
  await expect(page.getByTestId('main-action')).toContainText('Continue practicing');
  await expect(page.getByTestId('needs-attention')).toContainText('Keep practicing And (∧)');
  const nav=page.getByRole('navigation',{name:'Main'});
  await expect(nav.getByRole('link')).toHaveText(['Home','Learn','Progress','Profile']);
  expect(errors).toEqual([]);
});

test('the profile can be saved, and a wrong current password shows an error without signing out',async({page})=>{
  const {errors,calls}=await mock(page,{overrides:{'POST /profile/password':{status:400,body:{error:{code:'INVALID_CURRENT_PASSWORD',message:'Current password is incorrect.'}}}}});
  await page.goto(`${root}/profile`);
  await expect(page.getByTestId('profile-form')).toContainText('ana@example.test');
  await page.getByLabel('Full name').fill('Ana R.');
  await page.getByRole('button',{name:'Save profile'}).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  const pw=page.getByTestId('password-form');
  await pw.getByLabel('Current password').fill('wrong-password-x');
  await pw.getByLabel(/New password/).fill('another-long-password');
  await pw.getByLabel('Confirm new password').fill('another-long-password');
  await pw.getByRole('button',{name:'Change password'}).click();
  await expect(pw.getByRole('alert')).toHaveText('Current password is incorrect.');
  await expect(page).toHaveURL(/\/profile$/);
  expect(calls.find(c=>c.key==='PUT /profile').body).toEqual({fullName:'Ana R.'});
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

// 2026-11-30: show/hide, a live match check, a renewed token after a password change, and
// "Sign out of all devices".
test('password fields can be shown, say whether they match, and a change keeps this device signed in',async({page})=>{
  const renewed=token(1800);
  const {errors,calls}=await mock(page,{overrides:{'POST /profile/password':{status:'updated',accessToken:renewed,tokenType:'Bearer'}}});
  await page.goto(`${root}/profile`);
  const pw=page.getByTestId('password-form');
  const current=pw.getByLabel('Current password');
  await current.fill('old-long-password');
  await expect(current).toHaveAttribute('type','password');
  await pw.getByRole('button',{name:/Show current password/}).click();
  await expect(current).toHaveAttribute('type','text');
  await pw.getByRole('button',{name:/Hide current password/}).click();
  await expect(current).toHaveAttribute('type','password');
  await pw.getByLabel(/New password/).fill('another-long-password');
  await pw.getByLabel('Confirm new password').fill('another-long');
  await expect(pw.getByTestId('password-match')).toHaveText('Passwords do not match yet.');
  await pw.getByLabel('Confirm new password').fill('another-long-password');
  await expect(pw.getByTestId('password-match')).toHaveText('Passwords match.');
  await pw.getByRole('button',{name:'Change password'}).click();
  await expect(pw.getByRole('status')).toContainText('Password changed.');
  expect(calls.find(c=>c.key==='POST /profile/password').body).toEqual({currentPassword:'old-long-password',newPassword:'another-long-password'});
  expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('logic-lab-session')).token)).toBe(renewed);
  await expect(current).toHaveValue('');
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('sign out of all devices asks first, then ends this session too',async({page})=>{
  const {errors,calls}=await mock(page,{overrides:{'POST /session/revoke':{}}});
  await page.goto(`${root}/profile`);
  const box=page.getByTestId('sessions');
  await box.getByRole('button',{name:'Sign out of all devices'}).click();
  await box.getByRole('button',{name:'Cancel'}).click();
  expect(calls.some(c=>c.key==='POST /session/revoke')).toBe(false);
  await box.getByRole('button',{name:'Sign out of all devices'}).click();
  await box.getByRole('button',{name:'Yes, sign out everywhere'}).click();
  await expect(page).toHaveURL(/\/login/);
  expect(calls.filter(c=>c.key==='POST /session/revoke')).toHaveLength(1);
  expect(await page.evaluate(()=>sessionStorage.getItem('logic-lab-session'))).toBeNull();
  expect(errors).toEqual([]);
});

test('Progress shows tests, mistake review with a rating, and remediation history',async({page})=>{
  const {errors,calls}=await mock(page);
  await page.goto(`${root}/progress`);
  await expect(page.getByTestId('tests-section').getByRole('link',{name:'Open tests'})).toHaveAttribute('href','/tests');
  const review=page.getByTestId('mistake-review');
  await expect(review).toContainText('Your answer: true · Correct answer: false');
  await expect(review).toContainText('Negation flips a true value to false.');
  await review.getByRole('button',{name:'Helpful',exact:true}).click();
  await expect(review.getByRole('button',{name:'Helpful',exact:true})).toHaveAttribute('aria-pressed','true');
  expect(calls.find(c=>c.key==='POST /attempts/att-1/explanation/rating').body).toEqual({rating:'helpful'});
  await expect(page.getByTestId('remediation-history')).toContainText('Extra practice assigned');
  expect(errors).toEqual([]);
});
