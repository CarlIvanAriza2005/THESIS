import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import {FOCUS,MISTAKES,operationLabel} from '../content/learning-content.js';

// "Where to focus": per logic operation, correct count from the pre-test, weakest first (the
// server orders them), the most common slip, and a Practice this link. The data holds only
// counts and mistake codes. Suggestions only: practice stays open to every operation.
export const focusPracticeLink=({operation,mistake})=>`/exercises?connective=${operation}${mistake?`&focus=${mistake}`:''}`;
export default function FocusAreas({areas}){
  if(!areas?.length)return null;
  return <section className="mt-6 rounded-xl border border-stone-200 bg-white p-6" data-testid="focus-areas">
    <h2 className="font-semibold">{FOCUS.title}</h2>
    <p className="mt-2 text-sm text-stone-600">{FOCUS.intro}</p>
    <ol className="mt-4 space-y-3">{areas.map(area=><li key={area.operation} data-testid={`focus-${area.operation}`} className="rounded-lg border border-stone-100 p-4">
      <p className="font-semibold">{operationLabel(area.operation)} <span className="ml-2 font-normal text-stone-600">{FOCUS.score(area.correct,area.total)}</span></p>
      {area.mistake&&MISTAKES[area.mistake]&&<p className="mt-1 text-sm text-stone-600">{FOCUS.mistakeLabel} {MISTAKES[area.mistake]}</p>}
      <Link className="mt-2 inline-block text-sm text-emerald-800 underline" to={focusPracticeLink(area)} aria-label={`${FOCUS.practice}: ${operationLabel(area.operation)}`}>{FOCUS.practice}</Link>
    </li>)}</ol>
  </section>;
}
// For the pre-test results screen: loads the summary; shows nothing if unavailable.
export function PretestFocus(){
  const [areas,setAreas]=useState(null);
  useEffect(()=>{let active=true;assessmentApi.pretestFocus().then(f=>{if(active&&f?.status==='available')setAreas(f.areas);}).catch(()=>{});return()=>{active=false;};},[]);
  return <FocusAreas areas={areas}/>;
}
