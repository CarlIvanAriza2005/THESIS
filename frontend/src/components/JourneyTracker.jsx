import {Link} from 'react-router-dom';
import {JOURNEY,GUIDE_CARD} from '../content/learning-content.js';

// Consent → Pre-test → Practice → Post-test → Tasks, from existing data: the dashboard is reached
// only after consent; practice runs until the post-test is submitted. The questionnaire is done on
// paper (author decision 2026-11-26), so it is not shown; after the tasks every step is done.
export function currentStep({tests,tasksSubmitted}){
  if(!tests?.pretest)return 'pretest';
  if(!tests?.posttest)return 'practice';
  if(!tasksSubmitted)return 'tasks';
  return 'done';
}
export default function JourneyTracker({summary,tasksSubmitted}){
  const current=currentStep({tests:summary?.tests,tasksSubmitted});
  const index=current==='done'?JOURNEY.steps.length:JOURNEY.steps.findIndex(s=>s.key===current);
  return <nav aria-label={JOURNEY.title} className="mt-6 rounded-xl border border-stone-200 bg-white p-5" data-testid="journey">
    <h2 className="text-sm font-semibold text-stone-500">{JOURNEY.title}</h2>
    <ol className="mt-3 flex flex-wrap gap-2">{JOURNEY.steps.map((step,i)=>{
      const state=i<index?'done':i===index?'current':'upcoming';
      return <li key={step.key} data-testid={`journey-${step.key}`} data-state={state} aria-current={state==='current'?'step':undefined}
        className={'rounded-full px-3 py-1 text-sm '+(state==='current'?'bg-emerald-900 font-semibold text-white':state==='done'?'bg-emerald-50 text-emerald-900':'bg-stone-100 text-stone-500')}>
        {state==='done'&&<span aria-hidden="true">✓ </span>}{step.label}
        {state==='current'&&<span className="sr-only"> ({JOURNEY.current})</span>}{state==='done'&&<span className="sr-only"> ({JOURNEY.done})</span>}
      </li>;})}</ol>
  </nav>;
}
export function GuideCard(){
  return <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5" data-testid="guide-card">
    <h2 className="font-semibold">{GUIDE_CARD.title}</h2>
    <p className="mt-1 text-sm text-stone-600">{GUIDE_CARD.text}</p>
    <Link className="mt-3 inline-block text-sm text-emerald-800 underline" to="/guide">{GUIDE_CARD.action}</Link>
  </section>;
}
