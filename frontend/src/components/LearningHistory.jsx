import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import Formula from './Formula.jsx';
import ExplanationRating from './ExplanationRating.jsx';

const ACTIONS={'assign-practice':'Extra practice assigned','drop-difficulty':'Difficulty lowered for more support'};
const PROFILES={'introductory':'First time on this pattern','targeted-refresher':'Refresher after earlier mastery','persistent-misconception':'Pattern repeated in recent answers'};
const date=value=>new Date(value).toLocaleString();

// Progress additions: tests link, mistake review (stored explanations only, never
// regenerated), and remediation history. Hidden quietly if the request fails.
export default function LearningHistory(){
  const [history,setHistory]=useState(null);
  useEffect(()=>{let active=true;assessmentApi.history().then(h=>{if(active)setHistory(h);}).catch(()=>{});return()=>{active=false;};},[]);
  return <>
    <section className="mt-10 rounded-xl border border-stone-200 bg-white p-6" data-testid="tests-section">
      <h2 className="font-semibold">Tests and results</h2>
      <p className="mt-1 text-sm text-stone-600">Take the pre-test and post-test, or review your submitted results.</p>
      <Link className="mt-2 inline-block text-sm text-emerald-800 underline" to="/tests">Open tests</Link>
    </section>
    {history&&<section className="mt-6" data-testid="mistake-review">
      <h2 className="font-semibold">Mistake review</h2>
      {history.mistakes.length===0?<p className="mt-2 text-sm text-stone-500">No incorrect practice answers yet.</p>:
      <ul className="mt-3 space-y-3">{history.mistakes.map(m=><li key={m.attemptId} className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500"><span className="capitalize">{m.targetConnective} · Level {m.difficultyLevel}</span><span>{date(m.submittedAt)}</span></div>
        <div className="mt-2 text-xl"><Formula tex={m.formulaTex}/></div>
        <p className="mt-1 text-sm text-stone-600">{Object.entries(m.variableAssignment).map(([k,v])=>`${k} = ${v?'true':'false'}`).join(', ')}</p>
        <p className="mt-2 text-sm">Your answer: <strong>{m.studentAnswer}</strong> · Correct answer: <strong>{m.correctValue?'true':'false'}</strong></p>
        {m.explanation?<div className="mt-3 rounded-lg bg-stone-50 p-3"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Why was I wrong?</p><p className="mt-1 text-sm leading-6">{m.explanation}</p><ExplanationRating attemptId={m.attemptId} initial={m.helpfulness}/></div>
          :<p className="mt-2 text-xs text-stone-500">No explanation was recorded for this attempt.</p>}
      </li>)}</ul>}
    </section>}
    {history&&<section className="mt-6" data-testid="remediation-history">
      <h2 className="font-semibold">Remediation history</h2>
      {history.remediation.length===0?<p className="mt-2 text-sm text-stone-500">No remediation yet.</p>:
      <ul className="mt-3 space-y-2 text-sm">{history.remediation.map(r=><li key={r.attemptId} className="rounded-lg border border-stone-200 bg-white px-4 py-3">
        <span className="capitalize font-medium">{r.targetConnective}</span>: {ACTIONS[r.action]??r.action}{r.profile&&<span className="text-stone-500"> · {PROFILES[r.profile]??r.profile}</span>}<span className="text-stone-500"> · Level {r.currentDifficulty}</span>
        <span className="block text-xs text-stone-400">{date(r.submittedAt)}</span></li>)}</ul>}
    </section>}
  </>;
}
