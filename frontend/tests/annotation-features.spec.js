import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/annotation-features.spec.js
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=seconds=>`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url')}.test`;
const exercise={exerciseId:'exercise-demo',targetConnective:'negation',difficultyLevel:2,formulaTex:String.raw`\neg\left(p \lor q\right)`,variableAssignment:{p:true,q:false},intermediateSteps:[{operationPath:'/operand',formulaTex:String.raw`p \lor q`}]};
const mastery={scoredCount:2,correctCount:1,accuracy:.5,sufficientEvidence:false,mastered:false};
const about={templateId:'neg-2c',annotationStatus:'adviser-approved-2026-10-21',concept:'Negating a disjunction (De Morgan\'s law).',explanation:'Evaluate p∨q first: it is true when at least one operand is true.',computerStudiesExample:'`if (!(isEmpty || hasError))` runs only when the list is not empty.'};
const explanation='You marked ¬(p ∨ q) as true, but p ∨ q was true, so its negation is false.';

async function open(page,{aboutResponse,recommendations}){
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(session=>sessionStorage.setItem('logic-lab-session',JSON.stringify(session)),{token:token(900),email:'preview@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    let body;
    // Mirrors the backend's default disabled consent mode; consent is not under test here.
    if(path.endsWith('/research/consent'))body={required:false,accepted:false,document:null,acceptedAt:null};
    else if(path.endsWith('/exercises/exercise-demo'))body=exercise;
    else if(path.endsWith('/attempts'))body={attemptId:'demo-attempt',isCorrect:false,targetConnective:'negation',currentDifficulty:2,mastery,remediation:{action:'assign-practice',profile:null}};
    else if(path.endsWith('/diagnostics'))body={violations:[{violationIdentifier:'NEG_TRUE_NOT_INVERTED'}]};
    else if(path.endsWith('/explanation'))body={status:'generated',explanation};
    else if(path.endsWith('/about-formula')&&aboutResponse)body=aboutResponse;
    else if(path.endsWith('/practice-recommendations')&&recommendations)body=recommendations;
    else return route.abort();
    await route.fulfill({json:body});
  });
  await page.goto(`${root}/exercises/exercise-demo`);
  await page.locator('input[name="/operand"][value="true"]').check({force:true});
  await page.getByRole('button',{name:'Next step'}).click();   // steps come one at a time
  await page.locator('input[name="final"][value="true"]').check({force:true});
  await page.getByRole('button',{name:'Check answer'}).click();
  await expect(page.getByTestId('explanation')).toHaveText(explanation);
  return errors;
}

test('annotated template attempt shows a separate About this formula note',async({page})=>{
  const errors=await open(page,{aboutResponse:{attemptId:'demo-attempt',status:'available',about}});
  const note=page.getByTestId('about-formula');
  await expect(note).toBeVisible();
  await expect(note.getByRole('heading',{name:'About this formula'})).toBeVisible();
  await expect(note).toContainText(about.concept);
  await expect(note).toContainText('It does not diagnose your answer.');
  await expect(note.locator('code')).toHaveText('if (!(isEmpty || hasError))');
  // Separate from the AI explanation and from next-step guidance.
  await expect(note.getByTestId('explanation')).toHaveCount(0);
  await expect(note).not.toContainText('Your next step');
  await expect(note).not.toContainText('draft');
  expect(errors).toEqual([]);
});

test('a disabled note (the default) is never displayed',async({page})=>{
  const errors=await open(page,{aboutResponse:{status:'disabled',about:null}});
  await expect(page.getByText('Your next step')).toBeVisible();
  await expect(page.getByTestId('about-formula')).toHaveCount(0);
  await expect(page.getByText('About this formula')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('exercises without an annotation keep the existing result UI',async({page})=>{
  const errors=await open(page,{aboutResponse:{attemptId:'demo-attempt',status:'not-applicable',about:null}});
  await expect(page.getByText('Your next step')).toBeVisible();
  await expect(page.getByTestId('about-formula')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a failed note request is silent and leaves the result intact',async({page})=>{
  const errors=await open(page,{});
  await expect(page.getByText('Not quite right')).toBeVisible();
  await expect(page.getByTestId('about-formula')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(errors).toEqual([]);
});

const suggestions={attemptId:'demo-attempt',version:'targeting-v1',status:'targeted',reason:'repeated-violation',exercises:[
  {exerciseId:'s-1',templateId:'neg-2c',targetConnective:'negation',difficultyLevel:2},{exerciseId:'s-2',templateId:'neg-2e',targetConnective:'negation',difficultyLevel:2}]};

test('targeted suggestions appear in the next-step block beside the existing library link',async({page})=>{
  const errors=await open(page,{recommendations:suggestions});
  const block=page.getByTestId('suggested-practice');
  await expect(block).toBeVisible();
  await expect(block.getByRole('link')).toHaveCount(2);
  await expect(block.getByRole('link').first()).toHaveAttribute('href','/exercises/s-1');
  await expect(block).not.toContainText(/misconception|you believe|you think/i);
  await expect(page.getByRole('link',{name:'Find another practice exercise'})).toBeVisible();
  await expect(page.getByTestId('about-formula')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('disabled or fallback targeting keeps the existing next-step UI',async({page})=>{
  for(const recommendations of [{status:'disabled',exercises:[]},{status:'fallback',reason:'insufficient-repeated-evidence',exercises:[]}]){
    const errors=await open(page,{recommendations});
    await expect(page.getByRole('link',{name:'Find another practice exercise'})).toBeVisible();
    await expect(page.getByTestId('suggested-practice')).toHaveCount(0);
    expect(errors).toEqual([]);
  }
});
