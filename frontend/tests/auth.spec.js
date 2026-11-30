import {test,expect} from '@playwright/test';
import {TEST_EMAIL_PREFIX} from './support/pretest.js';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
// Screenshots go to the gitignored test-results/ by default. To refresh the committed
// copies in docs/frontend-phase1/, run with UPDATE_UX_SCREENSHOTS=1.
const screenshots=process.env.UPDATE_UX_SCREENSHOTS==='1'?'../docs/frontend-phase1':'test-results/frontend-phase1';
mkdirSync(screenshots,{recursive:true});
test('real API: register, login, protected page, bearer request, expiry, logout',async({page})=>{
 const email=`${TEST_EMAIL_PREFIX}phase1-${randomUUID()}@example.test`;
 const password=`Test-${randomUUID()}`;
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/app');await expect(page).toHaveURL(/login/);
 await page.screenshot({path:`${screenshots}/login.png`,fullPage:true});
 await page.getByRole('link',{name:'Create an account',exact:true}).click();
 await page.getByLabel('Full name').fill('Phase One Student');
 await page.getByLabel('Email address').fill(email);
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByLabel('Confirm password').fill(password);
 await page.screenshot({path:`${screenshots}/register.png`,fullPage:true});
 const registration=page.waitForResponse(r=>r.url().endsWith('/auth/register'));
 const login=page.waitForResponse(r=>r.url().endsWith('/auth/login'));
 await page.getByRole('button',{name:'Create account'}).click();
 expect((await registration).status()).toBe(201);
 // Registration signs the new account in right away and opens the dashboard.
 expect((await login).status()).toBe(200);
 await expect(page).toHaveURL(/app/);
 await expect(page.getByTestId('greeting')).toHaveText('Welcome back, Phase!');   // first name only
 await page.screenshot({path:`${screenshots}/workspace.png`,fullPage:true});
 await page.reload();await expect(page).toHaveURL(/app/);
 // A real protected endpoint answers with something other than 401: the bearer token is accepted. A fresh
 // account has no pre-test yet, so the practice lock answers 409 PRETEST_REQUIRED.
 const endpoint=page.waitForResponse(r=>r.url().includes('/diagnostics'));
 await page.evaluate(async()=>{const {assessmentApi}=await import('/src/api/client.js');try{await assessmentApi.diagnostics('00000000-0000-4000-8000-000000000001');}catch{}});
 const authorized=await endpoint;expect(authorized.status()).toBe(409);expect((await authorized.json()).error.code).toBe('PRETEST_REQUIRED');
 expect((await authorized.request().allHeaders()).authorization).toMatch(/^Bearer /);
 // Sign out is in the top bar of every student page (here: Profile).
 await page.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Profile',exact:true}).click();
 await page.getByRole('button',{name:'Sign out'}).click();
 await expect(page).toHaveURL(/login/);
 expect(await page.evaluate(()=>sessionStorage.getItem('logic-lab-session'))).toBeNull();
 await page.getByLabel('Email address').fill(email);
 await page.getByLabel('Password',{exact:true}).fill('invalid-password-for-test');
 await page.getByRole('button',{name:'Sign in'}).click();
 await expect(page.getByRole('alert')).toContainText('Invalid email or password');
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/app/);
 // Advance browser time only; authentication is still the real backend.
 // Fast-forward past the token's own expiry, whatever ACCESS_TOKEN_MINUTES the backend uses.
 await page.clock.install();await page.reload();
 const untilExpiry=await page.evaluate(()=>{const token=JSON.parse(sessionStorage.getItem('logic-lab-session')).token;return JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp*1000-Date.now();});
 await page.clock.fastForward(untilExpiry+60*1000);
 await expect(page).toHaveURL(/login/);
 await expect(page.getByRole('status')).toContainText('expired');
 await page.screenshot({path:`${screenshots}/expired.png`,fullPage:true});
 await page.clock.resume();
 // Test server rejection of a still locally unexpired but invalid signature.
 await page.evaluate(()=>{sessionStorage.setItem('logic-lab-session',JSON.stringify({email:'invalid@example.test',token:'e30.'+btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+900}))+'.invalid'}));});
 await page.goto('/app');
 await page.evaluate(async()=>{const {assessmentApi}=await import('/src/api/client.js');try{await assessmentApi.diagnostics('00000000-0000-4000-8000-000000000001');}catch{}});
 await expect(page).toHaveURL(/login/);await expect(page.getByRole('status')).toContainText('expired');
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:`${screenshots}/mobile-login.png`,fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
 console.log('Verified real registration 201, login 200, authenticated diagnostics 409 PRETEST_REQUIRED (not 401), persisted session, timer expiry, and backend 401 redirect.');
});
