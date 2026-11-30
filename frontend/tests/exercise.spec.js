import {test,expect} from '@playwright/test';
import {submitPretest,TEST_EMAIL_PREFIX} from './support/pretest.js';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
const directory='../docs/frontend-phase2';
mkdirSync(directory,{recursive:true});
test('seeded exercise to real violation and real AI feedback',async({page,context})=>{
 test.skip(process.env.RUN_LIVE_AI_TESTS !== '1', 'Opt in to the paid real-model browser test.');
 const email=`${TEST_EMAIL_PREFIX}phase2-${randomUUID()}@example.test`,password=`Test-${randomUUID()}`;
 // Registration requires Full name and Confirm password, then signs the new account in.
 await page.goto('/register');await page.getByLabel('Full name').fill('Spec Student');await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByLabel('Confirm password').fill(password);await page.getByRole('button',{name:'Create account'}).click();await expect(page).toHaveURL(/app/);
 await submitPretest(page);   // practice opens after the pre-test
 const exercises=await page.evaluate(async()=>{const {assessmentApi}=await import('/src/api/client.js');return (await assessmentApi.exercises()).exercises;});
 const exercise=exercises.find(e=>e.targetConnective==='negation'&&e.difficultyLevel===1&&e.intermediateSteps.length===0);
 expect(exercise).toBeTruthy();
 await page.goto(`/exercises/${exercise.exerciseId}`);
 await expect(page.getByTestId('exercise-formula').locator('.katex')).toBeVisible();
 await page.screenshot({path:`${directory}/exercise.png`,fullPage:true});
 const wrong=Object.values(exercise.variableAssignment)[0]?'true':'false';
 await page.locator(`input[name="final"][value="${wrong}"]`).check();
 const feedback=page.waitForResponse(r=>r.url().endsWith('/explanation'));
 await page.getByRole('button',{name:'Check answer',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Not quite right',exact:true})).toBeVisible();
 const response=await feedback;expect(response.status()).toBe(200);const body=await response.json();
 writeFileSync(`${directory}/real-feedback.json`,JSON.stringify({exerciseId:exercise.exerciseId,...body},null,2));
 expect(body.status).toBe('generated');
 await expect(page.getByTestId('explanation')).toHaveText(body.explanation);
 await page.screenshot({path:`${directory}/real-feedback.png`,fullPage:true});
 await page.getByTestId('close-result').click();
 await page.locator(`input[name="final"][value="${wrong==='true'?'false':'true'}"]`).check();await page.getByRole('button',{name:'Submit another attempt'}).click();
 await expect(page.getByRole('heading',{name:'Correct',exact:true})).toBeVisible();
 await expect(page.getByText('You corrected your answer. You can move on to another question.')).toBeVisible();
 await page.screenshot({path:`${directory}/correct-retry.png`,fullPage:true});
 const compound=exercises.find(e=>e.intermediateSteps.length>0);
 await page.goto(`/exercises/${compound.exerciseId}`);await expect(page.locator('input[type="radio"]')).toHaveCount((compound.intermediateSteps.length+1)*2);
 await page.goto('/exercises/00000000-0000-4000-8000-000000000001');await expect(page.getByRole('alert')).toContainText('no longer available');
 await context.setOffline(true);await page.getByRole('button',{name:'Try loading again'}).click();await expect(page.getByRole('alert')).toContainText('connection');await context.setOffline(false);
 console.log(`Real model feedback: ${body.explanation}`);
});
