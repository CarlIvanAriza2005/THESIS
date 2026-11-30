import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5174 --strictPort
// Read-only admin dashboard (author decision 2026-11-25): each page at desktop and 360 px width,
// codes only, auto-refresh, and the role separation (admins never see the student flow; students
// get a 403 page and request nothing).
const root='http://127.0.0.1:5174';
const forms={pretest:'pretest-v5',posttest:'posttest-v5'};
const base={generatedAt:'2026-11-25T08:00:00.000Z',studyForms:forms,excluded:{testAccounts:1,adminAccounts:'never exported'}};
const participants=[
  {code:'Student1',pseudonym:'S-aaa',consent:true,pretestSubmitted:true,practiceAttempts:42,posttestSubmitted:true,ctaSubmitted:true,pre:40,post:80,gain:40,preForm:'pretest-v6',postForm:'posttest-v6',preInStatistics:true,postInStatistics:true,preConverted:{testSetId:'pretest-v6',from:'pretest-v5',fromCorrect:6,fromTotal:15,correct:8,total:20}},
  {code:'Student2',pseudonym:'S-bbb',consent:true,pretestSubmitted:true,practiceAttempts:7,posttestSubmitted:false,ctaSubmitted:false,pre:53.333333,post:null,gain:null,preForm:'pretest-v6',postForm:null,preInStatistics:false,postInStatistics:false},
  {code:'Student10',pseudonym:'S-ccc',consent:false,pretestSubmitted:false,practiceAttempts:0,posttestSubmitted:false,ctaSubmitted:false,pre:null,post:null,gain:null}];
const CONNECTIVES=['negation','conjunction','disjunction','implication','biconditional'];
const phase=(total,top)=>({total,top,perConnective:CONNECTIVES.map((connective,i)=>({connective,frequency:i===3?total:0,percentage:i===3?100:0}))});
const misconceptions={pretest:phase(5,[{violationIdentifier:'IMP_TRUE_CASE_REJECTED',connective:'implication',frequency:5,percentage:100,title:'When an implication is true'}]),
  practice:phase(0,[]),posttest:phase(2,[{violationIdentifier:'IMP_TRUE_CASE_REJECTED',connective:'implication',frequency:2,percentage:100,title:'When an implication is true'}])};
const mastery={participants:3,perConnective:CONNECTIVES.map((connective,i)=>({connective,mastered:i}))};
const cta={n:2,raw:{n:2,mean:39,sd:12.73,median:39},percentage:{n:2,mean:75,sd:35.36,median:75},bands:{'High Transfer':1,Moderate:0,Partial:0,Minimal:1},
  perQuestion:[{questionId:'t2-q3',task:2,criterion:'transferToCodeContext',n:2,meanLevel:1.5},{questionId:'t1-q0',task:1,criterion:'logicalAccuracy',n:2,meanLevel:3.5}]};
const detail={participant:participants[0],perConnective:CONNECTIVES.map((connective,i)=>({connective,attempts:10-i,correct:5,mastered:i===0})),
  mistakes:{pretest:[{violationIdentifier:'NEG_TRUE_NOT_INVERTED',connective:'negation',count:2,title:'Negating a true statement'}],practice:[],posttest:[]}};

async function mock(page,{role='admin'}={}){
  const requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  const token=`test.${Buffer.from(JSON.stringify({sub:'00000000-0000-4000-8000-00000000000a',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.test`;
  await page.addInitScript(value=>sessionStorage.setItem('logic-lab-session',JSON.stringify(value)),{token,email:'admin@example.test'});
  await page.route('**/api/v1/**',route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');requests.push(`${route.request().method()} ${path}`);
    if(path==='/session')return route.fulfill({json:{role}});
    if(path.startsWith('/admin/')&&role!=='admin')return route.fulfill({status:403,json:{error:{code:'FORBIDDEN',message:'This page is for the research team only.'}}});
    if(path==='/admin/participants')return route.fulfill({json:{...base,participants}});
    if(path==='/admin/misconceptions')return route.fulfill({json:{...base,misconceptions}});
    if(path==='/admin/mastery')return route.fulfill({json:{...base,mastery}});
    if(path==='/admin/cta')return route.fulfill({json:{...base,cta}});
    if(path==='/admin/students/Student1')return route.fulfill({json:detail});
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    return route.abort();
  });
  return {requests,errors};
}
const noSideScroll=page=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);

for(const [label,viewport] of [['desktop',{width:1280,height:900}],['360 px',{width:360,height:740}]]){
  test(`admin pages at ${label}: participants, misconceptions, mastery, CTA and student detail`,async({page})=>{
    await page.setViewportSize(viewport);
    const {requests,errors}=await mock(page);
    await page.goto(`${root}/admin`);
    const table=page.getByTestId('admin-participants');
    await expect(table).toBeVisible();
    await expect(table.getByRole('columnheader')).toHaveText(['Code','Consent','Pre-test','Practice attempts','Post-test','CTA','Pre %','Post %','Gain']);
    await expect(table.locator('tbody tr')).toHaveCount(3);
    expect(await table.locator('tbody tr td:first-child').allInnerTexts()).toEqual(['Student1','Student2','Student10']);
    await expect(table.locator('tbody tr').first()).toContainText('40pretest-v6');
    await expect(table.locator('tbody tr').first().getByTestId('score-pre')).toHaveText('40pretest-v68/20, converted from 6/15 on pretest-v5');
    // A test on another version still shows its score, marked * (not in the statistics).
    await expect(table.locator('tbody tr').nth(1).getByTestId('score-pre')).toHaveText('53*pretest-v6');
    await expect(page.getByTestId('score-note')).toContainText('left out of the statistics');
    await expect(page.locator('main')).not.toContainText('@');   // codes only, never an email
    expect(await noSideScroll(page)).toBe(true);

    await page.getByRole('link',{name:'Misconceptions'}).click();
    for(const p of ['pretest','practice','posttest'])await expect(page.getByTestId(`admin-phase-${p}`)).toBeVisible();
    await expect(page.getByTestId('admin-phase-pretest')).toContainText('When an implication is true');
    await expect(page.getByTestId('admin-phase-practice')).toContainText('No mistakes recorded.');
    expect(await noSideScroll(page)).toBe(true);

    await page.getByRole('link',{name:'Mastery'}).click();
    await expect(page.getByTestId('admin-mastery').locator('tbody tr')).toHaveCount(5);
    await expect(page.getByTestId('admin-mastery')).toContainText('Or (∨)');
    expect(await noSideScroll(page)).toBe(true);

    await page.getByRole('link',{name:'CTA'}).click();
    await expect(page.getByTestId('admin-cta-summary')).toContainText('39.0 (12.7)');
    await expect(page.getByTestId('admin-cta-bands').locator('tbody tr')).toHaveCount(4);
    expect(await page.getByTestId('admin-cta-questions').locator('tbody tr td:first-child').allInnerTexts()).toEqual(['t2-q3','t1-q0']);   // hardest first
    expect(await noSideScroll(page)).toBe(true);

    await page.getByRole('link',{name:'Participants'}).click();
    await page.getByRole('link',{name:'Student1',exact:true}).click();
    await expect(page).toHaveURL(/\/admin\/students\/Student1$/);
    await expect(page.getByTestId('admin-student-connectives').locator('tbody tr')).toHaveCount(5);
    await expect(page.getByTestId('admin-student-pretest')).toContainText('NEG_TRUE_NOT_INVERTED');
    expect(await noSideScroll(page)).toBe(true);

    expect(requests.filter(r=>!r.startsWith('GET '))).toEqual([]);   // read-only: nothing but GET
    expect(requests.some(r=>/\/(dashboard|tests|exercises|progress|research\/consent)/.test(r))).toBe(false);   // no student flow
    expect(errors).toEqual([]);
  });
}

test('the participants page refreshes every 30 seconds',async({page})=>{
  await page.clock.install();
  const {requests}=await mock(page);
  await page.goto(`${root}/admin`);
  await expect(page.getByTestId('admin-participants')).toBeVisible();
  const count=()=>requests.filter(r=>r==='GET /admin/participants').length;
  const first=count();   // 1 (2 in development: React StrictMode mounts twice)
  expect(first).toBeGreaterThan(0);
  await page.clock.fastForward(30000);
  await expect.poll(count).toBe(first+1);
});

test('an admin never sees the student flow: student pages redirect to the dashboard',async({page})=>{
  const {requests}=await mock(page);
  await page.goto(`${root}/app`);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(`${root}/tests`);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('admin-shell')).toBeVisible();
  expect(requests.some(r=>/\/(dashboard|tests|research\/consent)/.test(r))).toBe(false);
});

test('a student who opens /admin gets a 403 page and no admin data is requested; signed out goes to sign-in',async({page})=>{
  const {requests}=await mock(page,{role:'student'});
  await page.goto(`${root}/admin`);
  await expect(page.getByTestId('admin-forbidden')).toContainText('403');
  await expect(page.getByTestId('admin-forbidden')).toContainText('This page is for the research team only.');
  expect(requests.filter(r=>r.includes('/admin/'))).toEqual([]);
  const signedOut=await page.context().newPage();
  await signedOut.goto(`${root}/admin`);
  await expect(signedOut).toHaveURL(/\/login$/);
});
