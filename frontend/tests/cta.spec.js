import {readFileSync} from 'node:fs';
const authored=JSON.parse(readFileSync(new URL('../../docs/cta-author-draft-v1.json',import.meta.url),'utf8'));
import {test,expect} from '@playwright/test';
// Each mock answers the app's research-consent status check (added after this spec was written).
const root='http://127.0.0.1:5174';
const keys=['logicalAccuracy','reasoningExplanation','connectiveApplication','transferToCodeContext'];
const tasks=[1,2,3].map(taskType=>({taskType,prompt:`TEST FIXTURE ONLY: task ${taskType}`}));
async function identity(page){const token=`test.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+900})).toString('base64url')}.test`;await page.addInitScript(value=>sessionStorage.setItem('logic-lab-session',JSON.stringify(value)),{token,email:'cta-ui@example.test'});}
test('CTA student submits full text and sees no scoring or AI panel',async({page})=>{
 await identity(page);let submitted;
 await page.route('**/api/v1/**',route=>{const path=new URL(route.request().url()).pathname;if(path.endsWith('/research/consent'))return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});if(path.includes('/cta/student/'))return route.fulfill({json:{status:'available',instruments:[{id:'fixture',tasks}]}});if(path.endsWith('/cta/submissions')){submitted=route.request().postDataJSON();return route.fulfill({status:201,json:{status:'submitted',submissionId:'fixture-submission'}});}return route.abort();});
 await page.goto(`${root}/cta/fixture-posttest`);const fields=page.getByLabel('Your full response');await expect(fields).toHaveCount(3);
 for(let i=0;i<3;i++)await fields.nth(i).fill(`Full response ${i+1}\nExplanation.`);
 await page.getByRole('button',{name:'Submit CTA responses'}).click();await expect(page.getByText('Your responses have been submitted for human assessment.')).toBeVisible();
 expect(submitted.responses).toEqual([1,2,3].map(taskType=>({taskType,text:`Full response ${taskType}\nExplanation.`})));await expect(page.getByText('Researcher CTA scoring')).toHaveCount(0);
});
test('researcher sees reviewed rubric, saves four scores and views own aggregate',async({page})=>{
 await identity(page);let saved=false,payload;
 await page.route('**/api/v1/**',route=>{const path=new URL(route.request().url()).pathname;if(path.endsWith('/research/consent'))return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});if(path.endsWith('/research/submissions'))return route.fulfill({json:{submissions:[{id:'s1',instrumentId:'fixture'}]}});if(path.endsWith('/ratings')){payload=route.request().postDataJSON();saved=true;return route.fulfill({status:201,json:{taskTotal:16}});}if(path.endsWith('/submissions/s1'))return route.fulfill({json:{submissionId:'s1',tasks,rubricVersion:'fixture-rubric',reviewStatus:'pending-expert-review',rubricDescriptors:authored.rubricDescriptors,responses:[{id:'r1',taskType:1,text:'Student explanation'}],ratings:saved?[{responseId:'r1',taskTotal:16}]:[],summary:saved?{status:'complete',total:48,percentage:100,classification:'High Transfer'}:{status:'incomplete',ratedTasks:2}}});return route.abort();});
 await page.goto(`${root}/research/cta`);await page.getByLabel('Submitted response set').selectOption('s1');await expect(page.getByText('Student explanation')).toBeVisible();
 for(const descriptors of Object.values(authored.rubricDescriptors))for(const text of descriptors)await expect(page.getByRole('listitem').filter({hasText:text})).toBeVisible();
 await expect(page.getByText('Pending review: pilot data only.')).toBeVisible();await expect(page.getByText(/CVI/)).toHaveCount(0);
 for(const label of ['Logical Accuracy','Reasoning Explanation','Connective Application','Transfer to Code Context'])await page.getByLabel(label,{exact:true}).selectOption('4');
 await page.getByLabel('Rating evidence').fill('Reasoning evidence');await page.getByRole('button',{name:'Record rating'}).click();await expect(page.getByText('48 / 48 · 100.00% · High Transfer')).toBeVisible();expect(payload.scores).toEqual(Object.fromEntries(keys.map(k=>[k,4])));
});
test('student cannot load researcher submissions and missing content is explicit',async({page})=>{
 await identity(page);await page.route('**/api/v1/**',route=>route.request().url().endsWith('/research/consent')?route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}}):route.request().url().includes('/research/')?route.fulfill({status:403,json:{error:{message:'Researcher access required.'}}}):route.fulfill({json:{status:'content-pending',instruments:[]}}));
 await page.goto(`${root}/research/cta`);await expect(page.getByRole('alert')).toHaveText('Researcher access required.');
 await page.goto(`${root}/cta/fixture-posttest`);await expect(page.getByText(/three tasks must be authored and reviewed before administration/)).toBeVisible();await expect(page.getByText(/CVI|expert/i)).toHaveCount(0);await expect(page.getByRole('button',{name:'Submit CTA responses'})).toHaveCount(0);
});
test('pilot content shows a neutral notice; adviser-approved content shows none; no CVI anywhere',async({page})=>{
 await identity(page);let reviewStatus='pending-expert-review';
 await page.route('**/api/v1/**',route=>{const path=new URL(route.request().url()).pathname;if(path.endsWith('/research/consent'))return route.fulfill({json:{required:false,accepted:false,document:null,acceptedAt:null}});if(path.includes('/cta/student/'))return route.fulfill({json:{status:'available',instruments:[{id:'fixture',tasks,reviewStatus,pilotEnabled:reviewStatus==='pending-expert-review'}]}});return route.abort();});
 await page.goto(`${root}/cta/fixture-posttest`);await expect(page.getByLabel('Your full response')).toHaveCount(3);
 await expect(page.getByText('Pilot task content: pending review. This submission is recorded as pilot data.')).toBeVisible();
 await expect(page.getByText(/CVI|expert/i)).toHaveCount(0);
 reviewStatus='adviser-approved';await page.reload();await expect(page.getByLabel('Your full response')).toHaveCount(3);
 await expect(page.getByText(/Pilot task content/)).toHaveCount(0);await expect(page.getByText(/CVI|expert/i)).toHaveCount(0);
});
