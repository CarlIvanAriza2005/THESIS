import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
const directory='../docs/frontend-phase3';
mkdirSync(directory,{recursive:true});
test('real account dashboard: mastered, in progress, untouched, navigation and mobile',async({page,context})=>{
 const email=`phase3-${randomUUID()}@example.test`,password=`Test-${randomUUID()}`;
 await page.goto('/register');await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account'}).click();await expect(page).toHaveURL(/login/);
 await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/app/);
 // Real assessment submissions through the same client; no DB state fabrication or AI calls.
 const progress=await page.evaluate(async()=>{
  const {assessmentApi}=await import('/src/api/client.js');const catalog=(await assessmentApi.exercises()).exercises;
  const neg=catalog.find(e=>e.targetConnective==='negation'&&e.difficultyLevel===1&&e.intermediateSteps.length===0);
  const conjunction=catalog.find(e=>e.targetConnective==='conjunction'&&e.difficultyLevel===2&&e.intermediateSteps.length===0);
  const negCorrect=!Object.values(neg.variableAssignment)[0];
  for(const correct of [false,true,true,true,true])await assessmentApi.submit(neg.exerciseId,{finalValue:String(correct?negCorrect:!negCorrect),intermediateValues:[]});
  const andCorrect=Object.values(conjunction.variableAssignment).every(Boolean);
  for(const correct of [true,false])await assessmentApi.submit(conjunction.exerciseId,{finalValue:String(correct?andCorrect:!andCorrect),intermediateValues:[]});
  return assessmentApi.progress();
 });
 writeFileSync(`${directory}/real-progress.json`,JSON.stringify({account:email,...progress},null,2));
 await page.getByRole('link',{name:'Your progress'}).click();await expect(page).toHaveURL(/progress/);
 const neg=page.getByTestId('progress-negation');await expect(neg).toContainText('80%');await expect(neg).toContainText('Mastered');
 const conjunction=page.getByTestId('progress-conjunction');await expect(conjunction).toContainText('50%');await expect(conjunction).toContainText('In progress');
 for(const c of ['disjunction','implication','biconditional'])await expect(page.getByTestId('progress-'+c)).toContainText('Not yet attempted');
 await page.screenshot({path:`${directory}/dashboard.png`,fullPage:true});
 await page.reload();await expect(neg).toContainText('80%');
 await conjunction.getByRole('link',{name:'Keep practicing'}).click();await expect(page).toHaveURL(/connective=conjunction&level=2/);
 await page.getByRole('link',{name:'Progress',exact:true}).click();
 await page.setViewportSize({width:390,height:844});await expect(neg).toContainText('80%');await page.screenshot({path:`${directory}/mobile.png`,fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await context.setOffline(true);await page.getByRole('button',{name:'Refresh progress'}).click();await expect(page.getByRole('alert')).toContainText('could not load');await context.setOffline(false);await page.getByRole('button',{name:'Refresh progress'}).click();await expect(neg).toContainText('80%');
 console.log('Real dashboard verified: negation mastered 4/5; conjunction in progress 1/2; three untouched connectives.');
});
