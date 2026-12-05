import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ValueChips,EnglishReading} from './SymbolFormula.jsx';
import {TEST_RUNNER,EXERCISE_SCREEN,OPERATION_ORDER,OPERATIONS,symbolTooltip} from '../content/learning-content.js';

// A test, one question per screen: "Question 5 of 15" (count from the test), Back/Next, then a
// review screen listing unanswered questions before submit. Answers are kept in this browser by
// the page (test-answer-store.js) and sent only on submit. Same screens for pre- and post-test.
//
// Per-question timing, recorded here and sent with the submission as an optional field (never
// shown, never scored): active visible time on the question (paused while the tab is hidden or
// another screen is showing), active time to the first answer on it, and the number of changes
// to an answer already given. Answers restored from an earlier visit have no first-answer time.

const TOKEN=/(<->|->|[¬∧∨→↔])/;
const OPERATION_OF={'¬':'negation','∧':'conjunction','∨':'disjunction','→':'implication','->':'implication','↔':'biconditional','<->':'biconditional'};
// The formula as text, every symbol with its name as a tooltip, and the names listed under it.
export function TestFormula({formula,english}){
  const parts=formula.split(TOKEN).filter(Boolean);
  const used=OPERATION_ORDER.filter(o=>parts.some(p=>OPERATION_OF[p]===o));
  return <div className="text-center">
    <p className="my-6 overflow-x-auto font-serif text-3xl" data-testid="test-formula">{parts.map((part,i)=>OPERATION_OF[part]
      ?<span key={i} data-symbol={OPERATION_OF[part]} title={symbolTooltip(OPERATION_OF[part])}>{part}</span>:<span key={i}>{part}</span>)}</p>
    <EnglishReading english={english}/>
    {used.length>0&&<p className="symbol-legend" data-testid="symbol-legend"><span>{EXERCISE_SCREEN.symbolsLabel}</span> {used.map(o=><span key={o} className="symbol-name">{symbolTooltip(o)}</span>)}</p>}
  </div>;
}

function useQuestionTiming(count){
  const entries=useRef(Array.from({length:count},()=>({activeMs:0,firstAnswerMs:null,answerChanges:0})));
  const clock=useRef({position:null,since:null});
  const now=()=>performance.now();
  const pause=useCallback(()=>{const c=clock.current;if(c.position!==null&&c.since!==null){entries.current[c.position].activeMs+=now()-c.since;c.since=null;}},[]);
  const show=useCallback(position=>{pause();clock.current={position,since:position!==null&&document.visibilityState==='visible'?now():null};},[pause]);
  useEffect(()=>{function visibility(){if(document.visibilityState==='hidden')pause();else if(clock.current.position!==null&&clock.current.since===null)clock.current.since=now();}
    document.addEventListener('visibilitychange',visibility);return()=>{document.removeEventListener('visibilitychange',visibility);pause();};},[pause]);
  const answered=useCallback((position,{first,change})=>{const e=entries.current[position];if(!e)return;
    const c=clock.current,running=c.position===position&&c.since!==null?now()-c.since:0;
    if(first&&e.firstAnswerMs===null)e.firstAnswerMs=e.activeMs+running;if(change)e.answerChanges++;},[]);
  const collect=useCallback(()=>{pause();return entries.current.map((e,position)=>({position,activeMs:Math.round(e.activeMs),
    firstAnswerMs:e.firstAnswerMs===null?null:Math.round(e.firstAnswerMs),answerChanges:e.answerChanges}));},[pause]);
  return useMemo(()=>({show,answered,collect}),[show,answered,collect]);
}

export default function TestRunner({exercises,answers,setAnswers,busy,restored,onSubmit,error,resultsLink}){
  const n=exercises.length,[index,setIndex]=useState(0),timing=useQuestionTiming(n);
  const keysOf=i=>[...exercises[i].intermediateSteps.map(s=>`${i}:${s.operationPath}`),`${i}:final`];
  const unanswered=exercises.map((_,i)=>i).filter(i=>keysOf(i).some(k=>!answers[k]));
  const reviewing=index===n;
  // fromReview: the student jumped here from the review screen to fix a missed question. Once it is
  // answered, offer the next missed question or the review screen directly (no clicking Next through the test).
  const [fromReview,setFromReview]=useState(false);
  const openMissed=i=>{setFromReview(true);setIndex(i);};
  useEffect(()=>{timing.show(reviewing?null:index);if(reviewing)setFromReview(false);},[index,reviewing,timing]);
  function choose(key,value){
    const position=Number(key.split(':')[0]),previous=answers[key];
    timing.answered(position,{first:!keysOf(position).some(k=>answers[k]),change:previous!==undefined&&previous!==value});
    setAnswers(all=>({...all,[key]:value}));
  }
  const choice=(key,label)=><fieldset key={key} className="answer-group"><legend>{label}</legend><div className="answer-options large">{['true','false'].map(value=>
    <label className={`answer-choice is-${value} ${answers[key]===value?'is-selected':''}`} key={value}><input type="radio" name={key} value={value} checked={answers[key]===value} onChange={()=>choose(key,value)}/><span>{value==='true'?EXERCISE_SCREEN.trueLabel:EXERCISE_SCREEN.falseLabel}</span></label>)}</div></fieldset>;
  function submit(event){event.preventDefault();if(busy||unanswered.length)return;onSubmit(timing.collect());}
  const exercise=exercises[index];
  const currentDone=!reviewing&&!keysOf(index).some(k=>!answers[k]);
  const nextMissed=unanswered.find(i=>i>index)??unanswered.find(i=>i!==index);
  const shortcut=useRef(null),showShortcut=fromReview&&currentDone;
  useEffect(()=>{if(showShortcut)shortcut.current?.scrollIntoView({block:'nearest',behavior:'smooth'});},[showShortcut,index]);
  return <form onSubmit={submit} className="test-large">
    {restored>0&&<p role="status" className="notice mt-6" data-testid="answers-restored">{TEST_RUNNER.restored(restored)}</p>}
    <p className="mt-4 text-sm text-stone-600" data-testid="answers-saved-note">{TEST_RUNNER.savedNote}</p>
    <fieldset disabled={busy}>
      {!reviewing&&<section key={exercise.exerciseId} className="mt-6 rounded-xl border bg-white p-7 pop-card" data-testid="test-question">
        <h2 className="text-lg font-semibold" data-testid="question-counter">{TEST_RUNNER.questionOf(index+1,n)}</h2>
        <TestFormula formula={exercise.formula} english={exercise.english}/>
        <ValueChips assignment={exercise.variableAssignment} sentence={false}/>
        {exercise.intermediateSteps.map((step,j)=>choice(`${index}:${step.operationPath}`,TEST_RUNNER.stepLabel(j+1,step.formula,step.english)))}
        {choice(`${index}:final`,TEST_RUNNER.finalLabel)}
        {showShortcut&&<div ref={shortcut} className="notice mt-6" data-testid="missed-shortcut" role="status">
          <p className="font-semibold">{TEST_RUNNER.missedDone}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {nextMissed!==undefined&&<button type="button" className="primary" data-testid="next-missed" onClick={()=>setIndex(nextMissed)}>{TEST_RUNNER.nextMissed(nextMissed+1)}</button>}
            <button type="button" className={nextMissed!==undefined?'secondary-action':'primary'} data-testid="back-to-review" onClick={()=>setIndex(n)}>{TEST_RUNNER.backToReview}</button>
          </div></div>}
        <div className="test-nav mt-6 flex flex-wrap gap-3">
          {index>0&&<button type="button" className="secondary-action" onClick={()=>setIndex(i=>i-1)}>{TEST_RUNNER.back}</button>}
          <button type="button" className="primary" onClick={()=>setIndex(i=>i+1)}>{index===n-1?TEST_RUNNER.toReview:TEST_RUNNER.next}</button>
        </div>
      </section>}
      {reviewing&&<section className="mt-6 rounded-xl border bg-white p-7" data-testid="review-screen">
        <h2 className="text-xl font-semibold">{TEST_RUNNER.reviewTitle}</h2>
        <p className="mt-2 text-stone-600">{TEST_RUNNER.reviewIntro}</p>
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">{exercises.map((_,i)=>{const missing=unanswered.includes(i);
          return <li key={i} data-testid={`review-${i+1}`} data-answered={!missing}><button type="button" className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${missing?'border-red-300 bg-red-50':'border-emerald-200 bg-emerald-50'}`} onClick={()=>openMissed(i)} aria-label={TEST_RUNNER.goTo(i+1)}>
            {TEST_RUNNER.questionOf(i+1,n)}: <strong>{missing?TEST_RUNNER.notAnswered:TEST_RUNNER.answered}</strong></button></li>;})}</ol>
        {unanswered.length>0?<div className="mt-4" data-testid="unanswered"><p role="alert" className="error">{TEST_RUNNER.answerAll}</p>
          <p className="mt-2 text-sm">{TEST_RUNNER.unansweredList} {unanswered.map(i=><button key={i} type="button" className="mr-2 underline" onClick={()=>openMissed(i)}>{TEST_RUNNER.goTo(i+1)}</button>)}</p></div>
          :<p className="notice mt-4" data-testid="all-answered">{TEST_RUNNER.allAnswered}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="secondary-action" onClick={()=>setIndex(n-1)}>{TEST_RUNNER.backToLast}</button>
          <button className="primary" type="submit" disabled={busy||unanswered.length>0}>{busy?TEST_RUNNER.submitting:TEST_RUNNER.submit}</button>
        </div>
      </section>}
    </fieldset>
    {error&&resultsLink}
  </form>;
}
