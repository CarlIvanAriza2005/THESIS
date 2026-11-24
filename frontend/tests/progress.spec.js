import {test,expect} from '@playwright/test';
import {submitPretest,TEST_EMAIL_PREFIX} from './support/pretest.js';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
// Screenshots and real-progress.json go to the gitignored test-results/ by default. To refresh
// the committed copies in docs/frontend-phase3/, run with UPDATE_UX_SCREENSHOTS=1.
const directory=process.env.UPDATE_UX_SCREENSHOTS==='1'?'../docs/frontend-phase3':'test-results/frontend-phase3';
mkdirSync(directory,{recursive:true});
test('real account dashboard: mastered, in progress, untouched, navigation and mobile',async({page,context})=>{
 const email=`${TEST_EMAIL_PREFIX}phase3-${randomUUID()}@example.test`,password=`Test-${randomUUID()}`;
 // Registration requires Full name and Confirm password, then signs the new account in.
 await page.goto('/register');await page.getByLabel('Full name').fill('Spec Student');await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByLabel('Confirm password').fill(password);await page.getByRole('button',{name:'Create account'}).click();await expect(page).toHaveURL(/app/);
 await submitPretest(page);   // practice opens after the pre-test
 // Real assessment submissions through the same client; no DB state fabrication or AI calls.
 const progress=await page.evaluate(async()=>{
  const {assessmentApi}=await import('/src/api/client.js');const catalog=(await assessmentApi.exercises()).exercises;
  // Mastery counts only Level 2-3 attempts (mastery-v2), and formal test items are hidden from
  // practice, so use each connective's lowest scored level present in the catalog. The final
  // answer is what is scored (unanswered intermediate steps are not evidence), and the first
  // reply's isCorrect reveals the right value.
  const pick=connective=>catalog.filter(e=>e.targetConnective===connective&&e.difficultyLevel>=2).sort((a,b)=>a.difficultyLevel-b.difficultyLevel)[0];
  const neg=pick('negation'),conjunction=pick('conjunction');
  const answer=(exercise,finalValue)=>assessmentApi.submit(exercise.exerciseId,{finalValue,intermediateValues:[]});
  // Negation: 4 of the 5 scored attempts correct -> 80%, mastered.
  const first=await answer(neg,'true');const right=first.isCorrect?'true':'false',wrong=first.isCorrect?'false':'true';
  for(const value of first.isCorrect?[right,right,right,wrong]:[right,right,right,right])await answer(neg,value);
  // Conjunction: true once and false once, so exactly one of two is correct -> 50%, in progress.
  for(const value of ['true','false'])await answer(conjunction,value);
  return {...await assessmentApi.progress(),conjunctionLevel:conjunction.difficultyLevel};
 });
 writeFileSync(`${directory}/real-progress.json`,JSON.stringify({account:email,...progress},null,2));
 // Progress is reached from the main navigation.
 await page.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Progress',exact:true}).click();await expect(page).toHaveURL(/progress/);
 const neg=page.getByTestId('progress-negation');await expect(neg).toContainText('80%');await expect(neg).toContainText('Got it ✓');
 const conjunction=page.getByTestId('progress-conjunction');await expect(conjunction).toContainText('50%');await expect(conjunction).toContainText('In progress');
 for(const c of ['disjunction','implication','biconditional'])await expect(page.getByTestId('progress-'+c)).toContainText('Not yet attempted');
 await page.screenshot({path:`${directory}/dashboard.png`,fullPage:true});
 await page.reload();await expect(neg).toContainText('80%');
 await conjunction.getByRole('link',{name:'Keep practicing'}).click();await expect(page).toHaveURL(new RegExp(`connective=conjunction&level=${progress.conjunctionLevel}`));
 await page.getByRole('link',{name:'Progress',exact:true}).click();
 await page.setViewportSize({width:390,height:844});await expect(neg).toContainText('80%');await page.screenshot({path:`${directory}/mobile.png`,fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await context.setOffline(true);await page.getByRole('button',{name:'Refresh progress'}).click();await expect(page.getByRole('alert')).toContainText('could not load');await context.setOffline(false);await page.getByRole('button',{name:'Refresh progress'}).click();await expect(neg).toContainText('80%');
 console.log('Real dashboard verified: negation mastered 4/5; conjunction in progress 1/2; three untouched connectives.');
});
