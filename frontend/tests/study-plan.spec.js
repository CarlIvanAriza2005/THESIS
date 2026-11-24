import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/study-plan.spec.js
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const rows=['negation','conjunction','disjunction','implication','biconditional'].map(connectiveType=>({connectiveType,hasAttempts:false,masteryStatus:'not-mastered',currentDifficulty:null,mastery:{scoredCount:0,correctCount:0,accuracy:null,sufficientEvidence:false,mastered:false}}));
const open={violationIdentifier:'IMP_COUNTEREXAMPLE_ACCEPTED',title:'When an implication is false',connective:'implication',status:'open',streak:1,required:3,relapses:0,
  reviewCard:'You marked the implication true, but its antecedent is true and its consequent is false.',
  focusedPractice:{level:2,fallback:true,exercises:[{exerciseId:'f-1',targetConnective:'implication',difficultyLevel:2,revealsAtFinalAnswer:true}]}};
const support={...open,violationIdentifier:'IFF_MATCH_REJECTED',title:'When both sides of a biconditional match',connective:'biconditional',status:'needs-support',streak:0,relapses:2,focusedPractice:{level:null,fallback:false,exercises:[]}};
const resolved={violationIdentifier:'NEG_TRUE_NOT_INVERTED',title:'Negating a true statement',connective:'negation',status:'resolved',streak:3,required:3,relapses:0};

async function mock(page,plan){
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/research/consent'))return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    if(path.endsWith('/progress'))return route.fulfill({json:{connectives:rows}});
    if(path.endsWith('/study-plan')&&plan)return route.fulfill({json:plan});
    return route.abort();
  });
  return errors;
}

test('open, needs-support, and resolved episodes render with focused practice and fallback level',async({page})=>{
  const errors=await mock(page,{status:'available',version:'remediation-v2',episodes:[open,support,resolved]});
  await page.goto(`${root}/study-plan`);
  const card=page.getByTestId('episode-IMP_COUNTEREXAMPLE_ACCEPTED');
  await expect(card).toContainText('When an implication is false');
  await expect(card).toContainText(open.reviewCard);
  await expect(card.getByTestId('episode-progress')).toHaveText('Correct in a row on this pattern: 1 of 3');
  await expect(card).toContainText('from Standard level, the nearest level with matching exercises');
  await expect(card.getByRole('link',{name:'Practice exercise 1 (Standard)'})).toHaveAttribute('href','/exercises/f-1');
  const help=page.getByTestId('episode-IFF_MATCH_REJECTED');
  await expect(help).toContainText('Needs extra help');
  await expect(help).toContainText('No matching practice exercises are available yet');
  await expect(page.getByTestId('study-plan-history')).toContainText('Negating a true statement');
  await expect(page.locator('main')).not.toContainText(/you (think|believe)|misconception/i);
  expect(errors).toEqual([]);
});

test('a disabled plan shows a neutral notice, and Progress shows no link',async({page})=>{
  const errors=await mock(page,{status:'disabled',episodes:[]});
  await page.goto(`${root}/study-plan`);
  await expect(page.getByTestId('study-plan-disabled')).toBeVisible();
  await page.goto(`${root}/progress`);
  await expect(page.getByTestId('progress-negation')).toBeVisible();
  await expect(page.getByTestId('study-plan-link')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Progress links to the plan only when there are open patterns',async({page})=>{
  const errors=await mock(page,{status:'available',version:'remediation-v2',episodes:[open,resolved]});
  await page.goto(`${root}/progress`);
  await expect(page.getByTestId('study-plan-link')).toHaveText('Study plan: 1 pattern to review');
  await page.getByTestId('study-plan-link').click();
  await expect(page.getByRole('heading',{name:'Your study plan'})).toBeVisible();
  expect(errors).toEqual([]);
});

test('a failed plan request leaves Progress unchanged',async({page})=>{
  const errors=await mock(page,null);
  await page.goto(`${root}/progress`);
  await expect(page.getByTestId('progress-negation')).toBeVisible();
  await expect(page.getByTestId('study-plan-link')).toHaveCount(0);
  expect(errors).toEqual([]);
});
