import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import PracticeShell from '../components/PracticeShell.jsx';
import PracticeLocked,{isPracticeLocked} from '../components/PracticeLocked.jsx';
import {STUDY_PLAN,operationLabel} from '../content/learning-content.js';

// Proposed remediation-v2 Study Plan. Shows only what the server derives from the
// student's own attempts; it describes patterns in answers, not what a student believes.
function Episode({episode}){
  const practice=episode.focusedPractice;
  return <article data-testid={`episode-${episode.violationIdentifier}`} className="rounded-xl border border-stone-200 bg-white p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{episode.title}</h2>
      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{episode.status==='needs-support'?'Needs extra help':'In progress'}</span>
    </div>
    <p className="mt-1 text-xs text-stone-500">{operationLabel(episode.connective)}</p>
    {episode.reviewCard&&<p className="mt-4 leading-7 text-stone-700">{episode.reviewCard}</p>}
    <p className="mt-4 text-sm text-stone-600" data-testid="episode-progress">Correct in a row on this pattern: {episode.streak} of {episode.required}</p>
    {episode.status==='needs-support'&&<p className="mt-2 text-sm text-stone-600">This pattern has come back a few times. Consider asking your instructor to go over it with you.</p>}
    {practice?.exercises?.length>0?<div className="mt-4">
      <p className="text-sm font-semibold">Focused practice{practice.fallback?STUDY_PLAN.fallback(practice.level):''}</p>
      <ul className="mt-2 space-y-1">{practice.exercises.map((e,i)=><li key={e.exerciseId}><Link className="text-emerald-800 underline" to={`/exercises/${e.exerciseId}`}>{STUDY_PLAN.exerciseLink(i+1,e.difficultyLevel)}</Link></li>)}</ul>
    </div>:<p className="mt-4 text-sm text-stone-500">No matching practice exercises are available yet. Keep practicing from the library.</p>}
  </article>;
}

export default function StudyPlanPage(){
  const [plan,setPlan]=useState(null),[error,setError]=useState(''),[locked,setLocked]=useState(false);
  useEffect(()=>{let active=true;assessmentApi.studyPlan().then(p=>{if(active)setPlan(p);}).catch(e=>{if(!active)return;if(isPracticeLocked(e))setLocked(true);else setError('We could not load your study plan. Check your connection and try again.');});return()=>{active=false;};},[]);
  const open=plan?.episodes?.filter(e=>e.status!=='resolved')??[];
  const resolved=plan?.episodes?.filter(e=>e.status==='resolved')??[];
  return <PracticeShell>
    <Link to="/progress" className="text-sm text-emerald-800 underline">Back to progress</Link>
    <h1 className="mt-6 font-serif text-4xl">Your study plan</h1>
    {locked&&<PracticeLocked/>}{!plan&&!error&&!locked&&<p role="status" className="notice mt-8">Loading your study plan...</p>}
    {error&&<p role="alert" className="error mt-8">{error}</p>}
    {plan?.status==='disabled'&&<p className="notice mt-8" data-testid="study-plan-disabled">The study plan isn't available right now.</p>}
    {plan?.status==='available'&&<>
      <p className="mt-4 max-w-2xl leading-7 text-stone-600">These are answer patterns that came up several times in your recent practice. Each one closes after {open[0]?.required??3} correct answers in a row on exercises that test it.</p>
      {open.length===0&&<p className="notice mt-8" data-testid="study-plan-empty">Nothing to review right now. Keep practicing.</p>}
      <div className="mt-8 space-y-4">{open.map(e=><Episode key={`${e.violationIdentifier}-${e.streak}-${e.relapses}`} episode={e}/>)}</div>
      {resolved.length>0&&<section className="mt-10" data-testid="study-plan-history"><h2 className="font-semibold">Resolved</h2><ul className="mt-2 space-y-1 text-sm text-stone-600">{resolved.map((e,i)=><li key={`${e.violationIdentifier}-${i}`}>{e.title}</li>)}</ul></section>}
    </>}
  </PracticeShell>;
}
