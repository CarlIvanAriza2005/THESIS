import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import Formula from '../components/Formula.jsx';
import PracticeShell from '../components/PracticeShell.jsx';
import PracticeLocked,{isPracticeLocked} from '../components/PracticeLocked.jsx';
import {FOCUS,GUIDE_PAGE,DEMO_TEXT,OPERATION_ORDER,operationLabel,levelLabel} from '../content/learning-content.js';

// Filter the library by lesson (the 5 logic operations) and by level. The choice lives in the URL
// (?connective=&level=), the same parameters links from Home and Progress already use.
function LibraryFilters({items,params,setParams}){
  const connective=params.get('connective')??'',level=params.get('level')??'';
  const levels=[...new Set(items.map(e=>e.difficultyLevel).filter(Number.isInteger))].sort((a,b)=>a-b);
  const choose=(key,value)=>{const next=new URLSearchParams(params);if(value)next.set(key,value);else next.delete(key);
    if(key==='connective')next.delete('focus');setParams(next);};
  const chip=(key,value,label,current)=><button key={value||'all'} type="button" aria-pressed={current===value} onClick={()=>choose(key,value)}
    className={`rounded-full border px-4 py-2 text-sm ${current===value?'border-emerald-800 bg-emerald-800 font-semibold text-white':'border-stone-300 bg-white text-stone-700 hover:border-emerald-700'}`}>{label}</button>;
  return <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5" data-testid="library-filters" aria-label="Filter exercises">
    <p className="text-sm font-semibold text-stone-600">Lesson</p>
    <div className="mt-2 flex flex-wrap gap-2" data-testid="filter-lesson">{chip('connective','','All lessons',connective)}{OPERATION_ORDER.map(o=>chip('connective',o,operationLabel(o),connective))}</div>
    {levels.length>0&&<><p className="mt-4 text-sm font-semibold text-stone-600">Level</p>
    <div className="mt-2 flex flex-wrap gap-2" data-testid="filter-level">{chip('level','','All levels',level)}{levels.map(l=>chip('level',String(l),levelLabel(l),level))}</div></>}
  </section>;
}
import LessonCards from '../components/LessonCards.jsx';
export default function ExercisesPage(){const [items,setItems]=useState(null),[error,setError]=useState(''),[locked,setLocked]=useState(false),[reload,setReload]=useState(0);const [params,setParams]=useSearchParams(),[suggested,setSuggested]=useState([]);
// "Practice this" from Where to focus: questions that can show the pre-test slip come first, marked.
const focusKey=`${params.get('connective')??''}|${params.get('focus')??''}`;
useEffect(()=>{let active=true;setSuggested([]);const operation=params.get('connective'),mistake=params.get('focus');if(operation&&mistake)assessmentApi.focusPractice(operation,mistake).then(r=>{if(active)setSuggested(r.exercises.map(e=>e.exerciseId));}).catch(()=>{});return()=>{active=false;};},[focusKey]);
const rank=id=>{const i=suggested.indexOf(id);return i<0?Infinity:i;};
useEffect(()=>{let active=true;setError('');setLocked(false);setItems(null);assessmentApi.exercises().then(data=>{if(active)setItems(data.exercises);}).catch(e=>{if(!active)return;if(isPracticeLocked(e))setLocked(true);else setError('We could not load the exercises. Check your connection and try again.');});return()=>{active=false;};},[reload]);
const shown=items?.filter(e=>(!params.get('connective')||e.targetConnective===params.get('connective'))&&(!params.get('level')||e.difficultyLevel===Number(params.get('level')))).sort((a,b)=>rank(a.exerciseId)-rank(b.exerciseId));
return <PracticeShell><p className="eyebrow text-emerald-800">PRACTICE LIBRARY</p><h1 className="mt-4 font-serif text-4xl">Choose your next question.</h1><p className="mt-3 text-stone-600">Evaluate each formula using its given truth values.</p><p className="mt-3 text-sm"><Link to="/guide" className="text-emerald-800 underline" data-testid="guide-link">{GUIDE_PAGE.learnLink}</Link> · <Link to="/symbols" className="text-emerald-800 underline">{GUIDE_PAGE.symbolSheetLink}</Link></p>{locked&&<PracticeLocked/>}{!items&&!error&&!locked&&<p className="notice mt-6" role="status">Loading exercises...</p>}{error&&<div role="alert" className="error mt-6">{error}<button className="block underline mt-2" onClick={()=>setReload(n=>n+1)}>Try again</button></div>}{params.get('connective')&&<Link to="/exercises" className="mt-4 inline-block text-sm text-emerald-800 underline" data-testid="show-all-practice">{FOCUS.showAll}</Link>}{shown?.some(e=>suggested.includes(e.exerciseId))&&<p className="notice mt-6" data-testid="focus-suggested">{FOCUS.suggestedIntro}</p>}{shown?.length===0&&<p className="notice mt-6">No exercises are available at this level yet. <Link to="/exercises" className="underline">Browse all exercises</Link></p>}{items&&!locked&&<p className="mt-4"><Link to="/practice/demo" className="text-sm font-semibold text-emerald-800 underline" data-testid="demo-link">{DEMO_TEXT.link}</Link></p>}{items&&!locked&&<LibraryFilters items={items} params={params} setParams={setParams}/>}{items&&!locked&&<LessonCards operation={params.get('connective')} open={Boolean(params.get('connective'))}/>}<div className="mt-8 grid gap-4 sm:grid-cols-2">{shown?.map(e=><Link key={e.exerciseId} to={'/exercises/'+e.exerciseId} className="rounded-xl border border-stone-200 bg-white p-6 hover:border-emerald-700">{suggested.includes(e.exerciseId)&&<p className="mb-2 text-xs font-semibold text-amber-800" data-testid="suggested-badge">{FOCUS.suggestedBadge}</p>}<p className="mb-4 text-xs font-semibold text-emerald-800">{operationLabel(e.targetConnective)} / {levelLabel(e.difficultyLevel)}</p><div className="overflow-x-auto text-xl"><Formula tex={e.formulaTex}/></div><p className="mt-4 text-sm text-stone-500">{Object.entries(e.variableAssignment).map(([k,v])=>`${k} = ${v?'true':'false'}`).join(', ')}</p></Link>)}</div></PracticeShell>;}