import {test,expect} from '@playwright/test';
// Mocked API only: no backend, database, or AI calls; no screenshots. Start the dev server first:
//   npm run dev -- --port 5175 --strictPort
//   npx playwright test tests/score-conversion.spec.js
// Tests went from 15 to 20 items (author decision 2026-11-26). An earlier 15-item result is shown
// out of 20, always with its raw score; a 20-item result is shown as it is.
const root=process.env.ANNOTATION_UI_ROOT||'http://127.0.0.1:5175';
const token=`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+900,sub:'score-student'})).toString('base64url')}.test`;
const results={
  old:{sessionId:'s-old',testSetId:'pretest-v5',kind:'pretest',status:'submitted',correct:12,total:15,converted:{correct:16,total:20},submittedAt:'2026-11-25T00:00:00.000Z'},
  odd:{sessionId:'s-odd',testSetId:'posttest-v5',kind:'posttest',status:'submitted',correct:13,total:15,converted:{correct:17.3,total:20},submittedAt:'2026-11-25T00:00:00.000Z'},
  now:{sessionId:'s-now',testSetId:'pretest-v6',kind:'pretest',status:'submitted',correct:14,total:20,converted:null,submittedAt:'2026-11-26T00:00:00.000Z'}};

async function mock(page){
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>sessionStorage.setItem('logic-lab-session',JSON.stringify(s)),{token,email:'score@example.test'});
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/,'');
    if(path==='/research/consent')return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});
    const m=path.match(/^\/tests\/sessions\/(s-[a-z]+)(\/results)?$/);
    if(m){const r=results[m[1].slice(2)];return route.fulfill({json:m[2]?r:{...r,exercises:[]}});}
    if(path==='/tests/focus')return route.fulfill({json:{status:'available',areas:[]}});
    return route.abort();
  });
  return errors;
}

test('an earlier 15-question result is shown out of 20 with its raw score; a 20-question result is not converted',async({page})=>{
  const errors=await mock(page);
  await page.goto(`${root}/tests/sessions/s-old/results`);
  await expect(page.getByTestId('results-score')).toHaveText('16 / 20 correct');
  await expect(page.getByTestId('results-converted-note')).toHaveText('Converted from 12 / 15: your test had 15 questions, and scores are now shown out of 20.');
  await page.goto(`${root}/tests/sessions/s-odd/results`);
  await expect(page.getByTestId('results-score')).toHaveText('17.3 / 20 correct');
  await expect(page.getByTestId('results-converted-note')).toContainText('Converted from 13 / 15');
  await page.goto(`${root}/tests/sessions/s-now/results`);
  await expect(page.getByTestId('results-score')).toHaveText('14 / 20 correct');
  await expect(page.getByTestId('results-converted-note')).toHaveCount(0);
  expect(errors).toEqual([]);
});
