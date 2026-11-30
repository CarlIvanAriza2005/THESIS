import {useCallback,useEffect,useState} from 'react';
import {Link,NavLink,Navigate,Route,Routes,useParams} from 'react-router-dom';
import {adminApi} from '../api/client.js';
import {useAuth} from '../context/AuthContext.jsx';
import {operationLabel} from '../content/learning-content.js';

// Read-only admin dashboard (author decision 2026-11-25). Only accounts with the admin role reach
// these pages (the server checks the role on every call); admins never see the student flow.
// Participants are shown by code only. Every figure comes from the server, computed by the same
// analysis as scripts/analyze-study.js. Nothing here changes any data.
const REFRESH_MS = 30000;
const num = (v, digits = 1) => (v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toFixed(digits));
const yes = v => (v ? 'Yes' : '—');
const meanSd = d => (d?.n ? `${num(d.mean)} (${num(d.sd)})` : '—');
// A participant's own test score with its version under it; * = not on the study form, so not in
// the statistics (2026-11-27: the list shows every student's own test, whatever its version).
// converted: a score from an older version shown on the newest one (e.g. 11/15 on v5 -> 15/20 on v6).
// Scores, percentages and gains are whole numbers (author request 2026-11-29: no decimal point).
const scoreCell = (value, form, inStatistics, key, converted) => value === null || value === undefined ? '—'
  : <span key={key} data-testid={`score-${key}`}>{num(value,0)}{inStatistics ? '' : '*'}{form && <span className="block text-xs text-stone-500">{form}</span>}
    {converted && <span className="block text-xs text-stone-500" data-testid="score-converted">{num(converted.correct,0)}/{converted.total}, converted from {converted.fromCorrect}/{converted.fromTotal} on {converted.from}</span>}</span>;
const SCORE_NOTE = 'Scores from an earlier test version are shown converted to the current test and counted in the statistics. * = left out of the statistics. Gain compares the two scores shown.';
const PHASE_LABEL = Object.freeze({pretest: 'Pre-test', practice: 'Practice', posttest: 'Post-test'});
const BAND_SHORT = Object.freeze({'High Transfer': 'High'});
const band = b => BAND_SHORT[b] ?? b ?? '—';
// p as written in the report: "< .001", otherwise three decimals without the leading zero.
const pText = p => (p === null || p === undefined ? '—' : p < 0.001 ? 'p < .001' : `p = ${p.toFixed(3).replace(/^0/, '')}`);

function useAdmin(load, {refreshMs = 0} = {}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[updated,setUpdated]=useState(null);
  const run=useCallback(()=>load().then(d=>{setData(d);setError('');setUpdated(new Date());}).catch(e=>setError(e.message)),[load]);
  useEffect(()=>{run();if(!refreshMs)return undefined;const timer=setInterval(run,refreshMs);return()=>clearInterval(timer);},[run,refreshMs]);
  return {data,error,updated};
}
// Tables scroll inside their own box on a narrow screen; the page never scrolls sideways.
function Table({head,rows,testId,caption}){
  return <div className="mt-3 max-w-full overflow-x-auto rounded-lg border border-stone-200 bg-white">
    <table className="admin-table w-full text-left text-sm" data-testid={testId}>
      {caption&&<caption className="sr-only">{caption}</caption>}
      <thead className="bg-stone-50"><tr>{head.map(h=><th key={h} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
      <tbody>{rows.map((row,i)=><tr key={i} className="border-t border-stone-100">{row.map((cell,j)=><td key={j} className="whitespace-nowrap px-3 py-2">{cell}</td>)}</tr>)}</tbody>
    </table></div>;
}
function Status({error,data,updated}){
  if(error)return <p role="alert" className="error mt-4">{error}</p>;
  if(!data)return <p role="status" className="mt-4">Loading…</p>;
  return updated?<p className="mt-1 text-xs text-stone-500" data-testid="admin-updated">Updated {updated.toLocaleTimeString()}{data.studyForms?.pretest?` · study forms ${data.studyForms.pretest} / ${data.studyForms.posttest}`:''}</p>:null;
}

function AdminShell({children}){
  const {logout}=useAuth();
  const tab=({isActive})=>`rounded-lg px-3 py-1.5 text-sm ${isActive?'bg-emerald-900 text-white':'hover:bg-stone-100'}`;
  return <div className="min-h-screen bg-[#f7f8f3]" data-testid="admin-shell">
    <header className="border-b border-stone-200 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
      <span className="mr-2 font-semibold">Logic Lab · Admin <span className="text-xs font-normal text-stone-500">(read-only)</span></span>
      <nav aria-label="Admin" className="flex flex-wrap gap-1">
        <NavLink end to="/admin" className={tab}>Participants</NavLink><NavLink to="/admin/summary" className={tab}>Summary</NavLink><NavLink to="/admin/misconceptions" className={tab}>Misconceptions</NavLink>
        <NavLink to="/admin/mastery" className={tab}>Mastery</NavLink><NavLink to="/admin/cta" className={tab}>CTA</NavLink></nav>
      <button type="button" onClick={logout} className="ml-auto rounded-lg px-3 py-1.5 text-sm hover:bg-stone-100">Sign out</button>
    </div></header>
    <main className="mx-auto max-w-6xl px-4 py-6">{children}</main></div>;
}

function ParticipantsPage(){
  const state=useAdmin(adminApi.participants,{refreshMs:REFRESH_MS});
  const rows=state.data?.participants??[];
  return <AdminShell><h1 className="font-serif text-3xl">Participants</h1>
    <p className="mt-1 text-sm text-stone-600">One row per participant code. Refreshes every 30 seconds. Test and admin accounts are not shown or counted{state.data?` (${state.data.excluded.testAccounts} test account(s) left out)`:''}.</p>
    <Status {...state}/>
    {state.data&&<Table testId="admin-participants" caption="Participants" head={['Code','Consent','Pre-test','Practice attempts','Post-test','CTA','Pre %','Post %','Gain']}
      rows={rows.map(p=>[<Link key="c" to={`/admin/students/${encodeURIComponent(p.code)}`} className="font-mono underline">{p.code}</Link>,
        yes(p.consent),yes(p.pretestSubmitted),p.practiceAttempts,yes(p.posttestSubmitted),yes(p.ctaSubmitted),scoreCell(p.pre,p.preForm,p.preInStatistics,'pre',p.preConverted),scoreCell(p.post,p.postForm,p.postInStatistics,'post',p.postConverted),num(p.gain,0)])}/>}
    {state.data&&<p className="mt-2 text-xs text-stone-500" data-testid="score-note">{SCORE_NOTE}</p>}
  </AdminShell>;
}

// The headline results, worded as in the Chapter 4 report.
function SummaryPage(){
  const state=useAdmin(adminApi.summary,{refreshMs:REFRESH_MS});
  const s=state.data?.summary;
  const pp=s?.prePost, t=pp?.tTest;
  const bands=s?Object.entries(s.cta.bands).map(([b,n])=>`${n} ${band(b)}`).join(', '):'';
  const top=s?[...s.practiceMistakes.perConnective].filter(c=>c.frequency>0).sort((a,b)=>b.frequency-a.frequency).slice(0,2):[];
  const rows=s?[
    ['Complete datasets',`${s.completeDatasets} of ${s.analysed}, ${s.missing?`${s.missing} missing an instrument`:'no one missing an instrument'} (target ${s.target})`],
    ['Pre-test → post-test',pp?`${num(pp.pre)}% → ${num(pp.post)}%, mean gain ${pp.gain>0?'+':''}${num(pp.gain)} points`:'—'],
    [pp?.test==='Wilcoxon signed-rank'?'Wilcoxon signed-rank test':'Paired t-test',
      pp?(pp.test==='paired t-test'&&t?`t(${t.df}) = ${num(t.t,2)}, ${pText(t.p)}, d = ${num(t.cohensD,2)} (${t.dLabel})`:pText(pp.wilcoxon.p)):'—'],
    ['Hake normalized gain',pp?.hake?.g!=null?`${num(pp.hake.g,2)} (${pp.hake.label})`:'—'],
    ['CTA',s.cta.n?`mean ${num(s.cta.mean)}%: ${bands}`:'—'],
    ["CTA reliability (Cronbach's alpha)",s.alpha.value!=null?`${num(s.alpha.value,2)} (${s.alpha.interpretation})`:'—'],
    ['Gain vs CTA (Objective 5)',s.objective5?`${s.objective5.method} = ${num(s.objective5.coefficient,2)}, ${pText(s.objective5.p)}`:'—'],
    ['Practice mistakes',s.practiceMistakes.total&&top.length?`${num(top.reduce((a,c)=>a+c.percentage,0),0)}% ${top.map(c=>`${c.connective} (${num(c.percentage)}%)`).join(' or ')}`:'—'],
    ['Flagged by the timing checks',s.flagged],
  ]:[];
  return <AdminShell><h1 className="font-serif text-3xl">Summary</h1>
    <p className="mt-1 text-sm text-stone-600">The headline results, computed the same way as the Chapter 4 report.</p>
    <Status {...state}/>
    {s&&<>
      <Table testId="admin-summary" caption="Summary" head={['Measure','Result']} rows={rows}/>
      {s.converted?.length>0&&<p className="mt-2 text-xs text-stone-500" data-testid="admin-summary-converted">Includes {s.converted.length} score(s) from an earlier test version ({[...new Set(s.converted.map(c=>c.testSetId))].join(', ')}), converted to the current test by proportion (the same share correct). They are not in the per-level results or KR-20.</p>}
      <h2 className="mt-6 font-semibold">Per connective (pre → post)</h2>
      <Table testId="admin-summary-connectives" caption="Per connective, pre-test to post-test" head={['Connective','Pre-test %','Post-test %']}
        rows={s.perConnective.map(c=>[operationLabel(c.connective),num(c.pre,0),num(c.post,0)])}/>
    </>}
  </AdminShell>;
}

function MisconceptionsPage(){
  const state=useAdmin(adminApi.misconceptions);
  const m=state.data?.misconceptions;
  return <AdminShell><h1 className="font-serif text-3xl">Misconceptions</h1>
    <p className="mt-1 text-sm text-stone-600">Mistake codes from the rule engine, counted separately for the pre-test, practice and the post-test.</p>
    <Status {...state}/>
    {m&&<div className="mt-4 grid gap-6 lg:grid-cols-3">{['pretest','practice','posttest'].map(phase=><section key={phase} className="min-w-0" data-testid={`admin-phase-${phase}`}>
      <h2 className="font-semibold">{PHASE_LABEL[phase]} <span className="text-sm font-normal text-stone-500">({m[phase].total} in all)</span></h2>
      {m[phase].top.length?<Table caption={`${PHASE_LABEL[phase]}: top mistake codes`} head={['Mistake','Code','Count','%']} rows={m[phase].top.map(t=>[t.title,<span key="c" className="font-mono text-xs">{t.violationIdentifier}</span>,t.frequency,num(t.percentage)])}/>
        :<p className="mt-2 text-sm text-stone-500">No mistakes recorded.</p>}
      <Table caption={`${PHASE_LABEL[phase]}: per connective`} head={['Connective','Count','%']} rows={m[phase].perConnective.map(c=>[operationLabel(c.connective),c.frequency,num(c.percentage)])}/>
    </section>)}</div>}
  </AdminShell>;
}

function MasteryPage(){
  const state=useAdmin(adminApi.mastery);
  const m=state.data?.mastery;
  return <AdminShell><h1 className="font-serif text-3xl">Mastery</h1>
    <p className="mt-1 text-sm text-stone-600">Participants who reached mastery in practice, per connective{m?`, out of ${m.participants}`:''}.</p>
    <Status {...state}/>
    {m&&<Table testId="admin-mastery" caption="Mastery per connective" head={['Connective','Mastered','Share']} rows={m.perConnective.map(c=>[operationLabel(c.connective),c.mastered,
      <span key="b" className="flex items-center gap-2"><span className="inline-block h-2 w-24 rounded bg-stone-100"><span className="block h-2 rounded bg-emerald-700" style={{width:`${m.participants?c.mastered/m.participants*100:0}%`}}/></span>{num(m.participants?c.mastered/m.participants*100:null,0)}%</span>])}/>}
  </AdminShell>;
}

function CtaPage(){
  const state=useAdmin(adminApi.cta);
  const c=state.data?.cta;
  return <AdminShell><h1 className="font-serif text-3xl">CTA</h1>
    <p className="mt-1 text-sm text-stone-600">Submitted CTA attempts, scored automatically (raw 12–48; CTA% = (raw − 12) / 36 × 100).</p>
    <Status {...state}/>
    {c&&<>
      <Table testId="admin-cta-summary" caption="CTA summary" head={['Attempts','Raw M (SD)','CTA% M (SD)']} rows={[[c.n,meanSd(c.raw),meanSd(c.percentage)]]}/>
      <h2 className="mt-6 font-semibold">Bands</h2>
      <Table testId="admin-cta-bands" caption="CTA bands" head={['Band','Count']} rows={Object.entries(c.bands).map(([band,n])=>[band,n])}/>
      <h2 className="mt-6 font-semibold">Mean level per question (hardest first)</h2>
      <Table testId="admin-cta-questions" caption="Mean level per question" head={['Question','Task','Criterion','Mean level (1–4)','Answers']} rows={c.perQuestion.map(q=>[<span key="q" className="font-mono text-xs">{q.questionId}</span>,q.task,q.criterion,num(q.meanLevel,2),q.n])}/>
    </>}
  </AdminShell>;
}

function StudentPage(){
  const {code}=useParams();
  const load=useCallback(()=>adminApi.student(code),[code]);
  const state=useAdmin(load);
  const d=state.data;
  return <AdminShell><p><Link to="/admin" className="text-sm underline">Back to participants</Link></p>
    <h1 className="mt-2 font-serif text-3xl">Participant <span className="font-mono">{code}</span></h1>
    {state.error?<p role="alert" className="error mt-4">{state.error}</p>:!d?<p role="status" className="mt-4">Loading…</p>:<>
      <Table testId="admin-student-summary" caption="Summary" head={['Consent','Pre %','Post %','Gain','Practice attempts','CTA']}
        rows={[[yes(d.participant.consent),scoreCell(d.participant.pre,d.participant.preForm,d.participant.preInStatistics,'pre',d.participant.preConverted),scoreCell(d.participant.post,d.participant.postForm,d.participant.postInStatistics,'post',d.participant.postConverted),num(d.participant.gain,0),d.participant.practiceAttempts,yes(d.participant.ctaSubmitted)]]}/>
      <p className="mt-2 text-xs text-stone-500">{SCORE_NOTE}</p>
      <h2 className="mt-6 font-semibold">Practice per connective</h2>
      <Table testId="admin-student-connectives" caption="Practice per connective" head={['Connective','Attempts','Correct','Mastered']} rows={d.perConnective.map(c=>[operationLabel(c.connective),c.attempts,c.correct,yes(c.mastered)])}/>
      <h2 className="mt-6 font-semibold">Mistake codes</h2>
      <div className="grid gap-6 lg:grid-cols-3">{['pretest','practice','posttest'].map(phase=><section key={phase} className="min-w-0" data-testid={`admin-student-${phase}`}>
        <h3 className="mt-3 text-sm font-semibold">{PHASE_LABEL[phase]}</h3>
        {d.mistakes[phase].length?<Table caption={`${PHASE_LABEL[phase]} mistakes`} head={['Mistake','Code','Count']} rows={d.mistakes[phase].map(x=>[x.title,<span key="c" className="font-mono text-xs">{x.violationIdentifier}</span>,x.count])}/>
          :<p className="mt-2 text-sm text-stone-500">None.</p>}</section>)}</div>
    </>}
  </AdminShell>;
}

// The admin area: only these routes exist for an admin; everything else goes to /admin.
export default function AdminApp(){
  return <Routes>
    <Route index element={<ParticipantsPage/>}/>
    <Route path="summary" element={<SummaryPage/>}/>
    <Route path="misconceptions" element={<MisconceptionsPage/>}/>
    <Route path="mastery" element={<MasteryPage/>}/>
    <Route path="cta" element={<CtaPage/>}/>
    <Route path="students/:code" element={<StudentPage/>}/>
    <Route path="*" element={<Navigate to="/admin" replace/>}/>
  </Routes>;
}

// A student who opens /admin: the server would refuse every call (403), so nothing is requested.
export function AdminForbidden(){
  return <main className="mx-auto max-w-xl px-6 py-16" data-testid="admin-forbidden"><h1 className="font-serif text-3xl">403: not available</h1>
    <p className="mt-3 leading-7">This page is for the research team only.</p><Link to="/app" className="primary mt-6 max-w-xs">Back to my dashboard</Link></main>;
}
