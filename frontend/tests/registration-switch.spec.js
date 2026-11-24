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
