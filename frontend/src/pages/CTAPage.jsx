import {useCallback,useEffect,useRef,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {apiRequest} from '../api/client.js';
import {CTA_SCREEN} from '../content/learning-content.js';
import {useAuth} from '../context/AuthContext.jsx';

// The Critical Thinking Transfer Tasks as ordered multiple choice (author decision 2026-11-25).
// One question per screen with its task scenario (and code block) above it; options in the order
// stored for this student; an answer is saved when the student continues and is then locked (no
// back button). Submit at the end. Scored automatically on the server; no score is shown here.
// Seconds per question: active time with the question on screen, paused while the tab is hidden.
export function CTAShell({children}){const {logout}=useAuth();return <div className="min-h-screen bg-[#f7f8f3]"><header className="practice-header"><Link to="/tests" className="brand">Logic Lab · CTA</Link><div className="flex items-center gap-6"><Link to="/app" data-testid="header-home">Home</Link><button type="button" onClick={logout} data-testid="header-sign-out">Sign out</button></div></header><main className="mx-auto max-w-3xl px-6 py-10">{children}</main></div>;}

function useActiveSeconds(key){
  const total=useRef(0),since=useRef(null);
  useEffect(()=>{total.current=0;since.current=document.visibilityState==='visible'?performance.now():null;
    function visibility(){if(document.visibilityState==='hidden'&&since.current!==null){total.current+=performance.now()-since.current;since.current=null;}
      else if(document.visibilityState==='visible'&&since.current===null)since.current=performance.now();}
    document.addEventListener('visibilitychange',visibility);return()=>document.removeEventListener('visibilitychange',visibility);},[key]);
  return useCallback(()=>Math.round((total.current+(since.current!==null?performance.now()-since.current:0))/100)/10,[]);
}

export default function CTAPage(){
  const {posttestId}=useParams();
  const [view,setView]=useState(null),[choice,setChoice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const load=useCallback(()=>apiRequest(`/cta/student/${posttestId}`).then(setView).catch(e=>setError(e.message)),[posttestId]);
  useEffect(()=>{setView(null);setError('');load();},[load]);
  const inProgress=view?.status==='in-progress',question=inProgress?view.questions[view.answered]:null;
  const seconds=useActiveSeconds(question?.id??'none');
  async function act(work){setBusy(true);setError('');try{await work();}catch(e){setError(e.message);await load();}finally{setBusy(false);}}
  const start=()=>act(async()=>setView(await apiRequest('/cta/attempts',{body:{posttestSessionId:posttestId}})));
  const next=event=>{event.preventDefault();if(!choice)return;act(async()=>{
    const saved=await apiRequest(`/cta/attempts/${view.attemptId}/answers`,{body:{questionId:question.id,optionId:choice,seconds:seconds()}});
    setChoice('');setView(v=>({...v,answered:saved.answered}));});};
  const submit=()=>act(async()=>{await apiRequest(`/cta/attempts/${view.attemptId}/submit`,{method:'POST'});setView({status:'submitted'});});
  const task=question?view.tasks.find(t=>t.taskType===question.taskType):null;
  return <CTAShell><h1 className="font-serif text-4xl">{CTA_SCREEN.title}</h1>
    {error&&<p role="alert" className="error mt-4">{error}</p>}
    {!view&&!error&&<p role="status" className="mt-6">Loading…</p>}
    {view?.status==='content-pending'&&<p className="notice mt-6">{CTA_SCREEN.contentPending}</p>}
    {view?.status==='submitted'&&<p role="status" className="notice mt-6" data-testid="cta-submitted">{CTA_SCREEN.submitted}</p>}
    {view?.status==='not-started'&&<section className="mt-6"><p className="leading-7">{CTA_SCREEN.intro}</p><button className="primary max-w-xs" disabled={busy} onClick={start}>{CTA_SCREEN.start}</button></section>}
    {question&&<form onSubmit={next} className="mt-6" data-testid="cta-question">
      <section className="rounded-xl border bg-white p-6" data-testid="cta-scenario">
        <p className="text-sm font-semibold text-emerald-900">{CTA_SCREEN.taskOf(task.taskType,view.tasks.length)}: {task.title}</p>
        <p className="mt-3 leading-7">{task.intro}</p>
        {task.code&&<pre className="mt-3 overflow-x-auto rounded-lg bg-stone-100 p-4 font-mono text-sm" data-testid="cta-code"><code>{task.code}</code></pre>}
        {task.outro&&<p className="mt-3 leading-7">{task.outro}</p>}
      </section>
      <fieldset className="mt-6 rounded-xl border bg-white p-6" disabled={busy}>
        <legend className="px-1 text-sm font-semibold" data-testid="cta-counter">{CTA_SCREEN.questionOf(view.answered+1,view.total)}</legend>
        <p className="font-semibold leading-7">{question.prompt}</p>
        <div className="mt-4 space-y-3">{question.options.map(option=><label key={option.id} className={`cta-option block rounded-lg border p-4 ${choice===option.id?'border-emerald-700 bg-emerald-50':'border-stone-200'}`}>
          <input type="radio" name={question.id} value={option.id} checked={choice===option.id} onChange={()=>setChoice(option.id)} className="mr-3"/>
          <span className="font-mono text-sm">{option.text}</span></label>)}</div>
        <p className="mt-4 text-sm text-stone-500">{CTA_SCREEN.lockedNote}</p>
        {!choice&&<p className="mt-2 text-sm text-stone-500">{CTA_SCREEN.chooseOne}</p>}
        <button className="primary max-w-xs" type="submit" disabled={busy||!choice}>{CTA_SCREEN.next}</button>
      </fieldset>
    </form>}
    {inProgress&&!question&&<section className="mt-6 rounded-xl border bg-white p-6" data-testid="cta-done"><p className="font-semibold">{CTA_SCREEN.doneTitle}</p>
      <button className="primary max-w-xs" disabled={busy} onClick={submit}>{busy?CTA_SCREEN.submitting:CTA_SCREEN.submit}</button></section>}
  </CTAShell>;
}
