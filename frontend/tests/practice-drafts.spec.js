import {test,expect} from '@playwright/test';
const root='http://127.0.0.1:5174';
// Tokens carry the student ID as subject, as the server issues them.
const STUDENT_A='30000000-0000-4000-8000-00000000000a',STUDENT_B='30000000-0000-4000-8000-00000000000b';
// jti makes every issued token distinct: a renewal in the same second must still be a new token.
let issued=0;
const tokenFor=(sub,seconds=900)=>`test.${Buffer.from(JSON.stringify({sub,exp:Math.floor(Date.now()/1000)+seconds,iat:Math.floor(Date.now()/1000),jti:++issued})).toString('base64url')}.test`;
const exercise={exerciseId:'exercise-demo',targetConnective:'conjunction',difficultyLevel:2,formulaTex:String.raw`p \land \neg q`,variableAssignment:{p:true,q:true},intermediateSteps:[{operationPath:'/right',formulaTex:String.raw`\neg q`}]};

test('renewing keeps practice drafts and the page mounted; another student never inherits them',async({page})=>{
  const logins=[];
  await page.addInitScript(session=>{if(!sessionStorage.getItem('logic-lab-session'))sessionStorage.setItem('logic-lab-session',JSON.stringify(session));},{token:tokenFor(STUDENT_A),email:'a@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/v1','');
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path==='/auth/login'){const {email}=route.request().postDataJSON();logins.push(email);
      return route.fulfill({json:{accessToken:tokenFor(email.startsWith('b@')?STUDENT_B:STUDENT_A),tokenType:'Bearer',expiresIn:900}});}
    if(path==='/profile')return route.fulfill({json:{email:'a@example.test',fullName:'Student A',schoolSection:''}});
    if(path==='/exercises')return route.fulfill({json:{exercises:[exercise]}});
    if(path==='/exercises/exercise-demo')return route.fulfill({json:exercise});
    return route.abort();
  });
  const token=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('logic-lab-session')).token);

  // Student A picks an answer but does not submit it.
  await page.goto(`${root}/exercises/exercise-demo`);
  await expect(page.getByTestId('exercise-formula')).toBeVisible();
  await page.locator('input[name="/right"][value="true"]').check();
  await page.getByTestId('exercise-formula').evaluate(node=>{node.dataset.sameNode='yes';});
  const before=await token();

  // Renew: new token for the same student. The draft stays and the page is never unmounted.
  await page.getByRole('button',{name:'Renew session',exact:true}).click();
  await page.getByLabel('Password',{exact:true}).fill('renewal-password-only');
  await page.getByRole('dialog').getByRole('button',{name:'Renew session'}).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(logins).toEqual(['a@example.test']);
  expect(await token()).not.toBe(before);
  await expect(page.locator('input[name="/right"][value="true"]')).toBeChecked();
  await expect(page.locator('[data-same-node="yes"]')).toHaveCount(1);
  await expect(page.getByText('Checking participation requirements...')).toHaveCount(0);

  // Student A signs out; student B signs in on the same tab and opens the same exercise in-app.
  await page.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email address').fill('b@example.test');
  await page.getByLabel('Password',{exact:true}).fill('student-b-password');
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page).toHaveURL(/\/app/);
  await page.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Learn',exact:true}).click();
  await page.getByRole('link',{name:/conjunction \/ Level 2/i}).click();
  await expect(page.getByTestId('exercise-formula')).toBeVisible();
  await expect(page.locator('input[name="/right"][value="true"]')).not.toBeChecked();
  await expect(page.locator('input[name="/right"][value="false"]')).not.toBeChecked();
});
