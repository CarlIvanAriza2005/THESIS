import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5174 --strictPort
// STUDENT_SELF_REGISTRATION (author decision 2026-11-25): when sign-up is off, the register page
// says "Use the account on your slip." and offers sign-in only; when on, the form is unchanged.
const root='http://127.0.0.1:5174';
async function mock(page,open){
  const requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/v1/**',route=>{const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');requests.push(`${route.request().method()} ${path}`);
    if(path==='/auth/registration')return route.fulfill({json:{open}});
    if(path==='/auth/register')return route.fulfill({status:403,json:{error:{code:'REGISTRATION_CLOSED',message:'Use the account on your slip.'}}});
    return route.abort();});
  return {requests,errors};
}

test('sign-up off: the register page shows the slip message and no form; sign-in has no create-account link',async({page})=>{
  const {requests,errors}=await mock(page,false);
  await page.goto(`${root}/register`);
  await expect(page.getByTestId('registration-closed')).toHaveText('Use the account on your slip.');
  await expect(page.getByLabel('Email address')).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Create account/})).toHaveCount(0);
  await page.getByRole('link',{name:/Go to sign in/}).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button',{name:/Sign in/})).toBeVisible();
  await expect(page.getByRole('link',{name:'Create an account'})).toHaveCount(0);
  expect(requests.filter(r=>r==='POST /auth/register')).toEqual([]);
  expect(errors).toEqual([]);
});

test('sign-up on: the register form is unchanged',async({page})=>{
  const {errors}=await mock(page,true);
  await page.goto(`${root}/register`);
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByRole('button',{name:/Create account/})).toBeVisible();
  await expect(page.getByTestId('registration-closed')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Sign in'})).toBeVisible();
  expect(errors).toEqual([]);
});

// QUICK_SIGN_IN=on (author decision 2026-12-03): one click enters with a number; the same browser
// returns to that number, and signing out asks first because the account cannot be reopened.
test('quick sign-in: one click enters, a new tab returns to the same number, sign-out asks first',async({page,context})=>{
  const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
  const token=`${b64({alg:'HS256'})}.${b64({sub:'33000000-0000-4000-8000-000000000007',tv:0})}.x`;
  let created=0;
  await context.route('**/api/v1/**',route=>{const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');
    if(path==='/auth/registration')return route.fulfill({json:{open:true,quickSignIn:true}});
    if(path==='/auth/quick'){created++;return route.fulfill({status:201,json:{accessToken:token,tokenType:'Bearer',participantCode:'7'}});}
    if(path==='/session')return route.fulfill({json:{role:'student'}});
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/dashboard')return route.fulfill({json:{fullName:null,practiceOpen:false,tasksSubmitted:false,focus:null,nextAction:{action:'take-pretest',to:'/tests'},
      summary:{mastered:0,total:5,practiced:0,tests:{pretest:false,posttest:false}},needsAttention:[]}});
    if(path==='/profile')return route.fulfill({json:{email:null,fullName:null,schoolSection:null}});
    return route.abort();});
  await page.goto(`${root}/login`);
  await expect(page.getByTestId('quick-sign-in')).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveCount(0);
  await page.getByRole('button',{name:/Sign in/}).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByTestId('student-number')).toContainText('student number 7');
  await expect(page.getByTestId('main-action')).toContainText('Take the pre-test');
  await page.goto(`${root}/profile`);
  await expect(page.getByTestId('profile-form')).toContainText('Student number: 7');
  await expect(page.getByTestId('password-form')).toHaveCount(0);
  const other=await context.newPage();   // the first tab was closed by accident
  await other.goto(`${root}/login`);
  await other.getByRole('button',{name:/Sign in/}).click();
  await expect(other.getByTestId('student-number')).toContainText('7');
  expect(created).toBe(1);
  other.once('dialog',d=>d.dismiss());
  await other.getByTestId('header-sign-out').click();
  await expect(other.getByTestId('student-number')).toBeVisible();
  other.once('dialog',d=>d.accept());
  await other.getByTestId('header-sign-out').click();
  await expect(other).toHaveURL(/\/login$/);
  await other.getByRole('link',{name:'Sign in with email instead'}).click();
  await expect(other.getByLabel('Email address')).toBeVisible();
});

test('a sleeping server: the page says it is starting, then offers one-click sign-in, never the email form',async({page})=>{
  await page.route('**/api/v1/auth/registration',async route=>{await new Promise(r=>setTimeout(r,17000));await route.fulfill({json:{open:true,quickSignIn:true}});});
  await page.goto(`${root}/register`);
  await expect(page.getByTestId('server-waking')).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveCount(0);
  await expect(page.getByTestId('quick-sign-in')).toBeVisible({timeout:25000});
  await expect(page.getByTestId('server-waking')).toHaveCount(0);
});
