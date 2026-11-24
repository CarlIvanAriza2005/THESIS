import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
const root='http://127.0.0.1:5174';
// Screenshots go to the gitignored test-results/ by default. To refresh the committed
// copies in docs/ux-restyle/, run with UPDATE_UX_SCREENSHOTS=1.
const folder=process.env.UPDATE_UX_SCREENSHOTS==='1'?'../docs/ux-restyle':'test-results/ux-restyle-screenshots';
mkdirSync(folder,{recursive:true});
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const exercise={exerciseId:'exercise-demo',targetConnective:'conjunction',difficultyLevel:2,formulaTex:String.raw`p \land \neg q`,variableAssignment:{p:true,q:true},intermediateSteps:[{operationPath:'/right',formulaTex:String.raw`\neg q`}]};
const mastery={scoredCount:5,correctCount:4,accuracy:.8,sufficientEvidence:true,mastered:true};
const rows=['negation','conjunction','disjunction','implication','biconditional'].map((connectiveType,i)=>({connectiveType,hasAttempts:i<3,masteryStatus:i===0?'mastered':'not-mastered',currentDifficulty:i<3?2:null,mastery:i===0?mastery:{scoredCount:i<3?3:0,correctCount:i<3?2:0,accuracy:i<3?2/3:null,sufficientEvidence:false,mastered:false}}));

test('UX layouts, keyboard, drafts, glossary, renewal and accessible progress',async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(session=>sessionStorage.setItem('logic-lab-session',JSON.stringify(session)),{token:token(115),email:'preview@example.test'});
  const submissions=[];
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    // The app checks research-consent status on every page (added after this spec was written).
    if(path.endsWith('/research/consent'))return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    let body;
    if(path.endsWith('/auth/login'))body={accessToken:token(900)};
    else if(path.endsWith('/progress'))body={connectives:rows};
    else if(path.endsWith('/exercises'))body={exercises:[exercise]};
    else if(path.endsWith('/exercises/exercise-demo'))body=exercise;
    else if(path.endsWith('/attempts')){submissions.push(route.request().postDataJSON());body={attemptId:'demo-attempt',isCorrect:false,targetConnective:'conjunction',currentDifficulty:2,mastery:{...mastery,correctCount:2,mastered:false},remediation:{action:'assign-practice'}};}
    else if(path.endsWith('/diagnostics'))body={violations:[{violationIdentifier:'NEG_TRUE_NOT_INVERTED'}]};
    else if(path.endsWith('/explanation'))body={status:'generated',explanation:'Negation reverses a truth value. Since q is true, ¬q is false. Revisit that step before evaluating the conjunction.'};
    else return route.abort();
    await route.fulfill({json:body});
  });
  await page.goto(`${root}/exercises/exercise-demo`);
  await expect(page.getByTestId('exercise-formula')).toBeVisible();
  await expect(page.getByText('· Standard',{exact:false})).toBeVisible();
  await expect(page.locator('.session-warning')).toBeVisible();
  // Steps come one at a time; T/F answer the current step.
  await page.keyboard.press('t');
  await expect(page.locator('input[name="/right"][value="true"]')).toBeChecked();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.keyboard.press('f');
  await expect(page.locator('input[name="final"][value="false"]')).toBeChecked();
  await page.getByRole('button',{name:'Open notation glossary'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByTestId('operations-table').locator('tbody tr')).toHaveCount(5);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('link',{name:'Progress',exact:true}).click();
  await expect(page).toHaveURL(/\/progress$/);   // leave the exercise before going back (else goBack can race the click)
  await page.goBack();
  await expect(page).toHaveURL(/\/exercises\/exercise-demo$/);
  await expect(page.locator('input[name="/right"][value="true"]')).toBeChecked();
  await page.getByRole('button',{name:'Next step'}).click();
  await expect(page.locator('input[name="final"][value="false"]')).toBeChecked();
  await page.screenshot({path:`${folder}/exercise.png`,fullPage:true});
  await page.getByRole('button',{name:'Renew session',exact:true}).click();
  await page.getByLabel('Password',{exact:true}).fill('preview-password-only');
  await page.getByRole('dialog').getByRole('button',{name:'Renew session'}).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.locator('.session-warning')).toHaveCount(0);
  await expect(page.locator('input[name="final"][value="false"]')).toBeChecked();   // still on the final step, draft kept
  await page.locator('input[name="final"][value="true"]').check();
  await page.getByRole('button',{name:'Check answer',exact:true}).click();
  await expect(page.getByTestId('explanation')).toBeVisible();
  expect(submissions).toEqual([{response:{finalValue:'true',intermediateValues:[{operationPath:'/right',value:'true'}]}}]);
  await expect(page.locator('main .primary:visible')).toHaveCount(1);
  await expect(page.locator('.explanation-panel')).toContainText('AI explanation');
  await page.getByRole('heading',{name:'Not quite right'}).scrollIntoViewIfNeeded();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await page.screenshot({path:`${folder}/feedback.png`});
  await page.getByRole('link',{name:'Progress',exact:true}).click();
  await expect(page.getByTestId('progress-negation')).toContainText('Got it ✓');
  await expect(page.getByRole('meter')).toHaveCount(5);
  await page.screenshot({path:`${folder}/dashboard.png`,fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:`${folder}/dashboard-mobile.png`,fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  // The navigation calls the exercise library "Learn" (renamed after this spec was written).
  await page.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Learn',exact:true}).click();
  await page.getByRole('link',{name:/And \(∧\) \/ Standard/}).click();
  await expect(page.getByTestId('step-counter')).toHaveText(/^Step 1 of/);
  await expect(page.locator('input[name="/right"][value="true"]')).not.toBeChecked();
  await page.screenshot({path:`${folder}/exercise-mobile.png`,fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
