import {useEffect,useState} from 'react';
import SymbolFormula,{ValueChips,EnglishReading} from './SymbolFormula.jsx';
import {EXERCISE_SCREEN,STEP_NOTES} from '../content/learning-content.js';

// One exercise, step by step: "Step 1 of 3: what is the value of p → q?" with that part of the
// formula highlighted, then the final answer. Large True/False buttons (radio inputs underneath,
// so keyboard and screen readers work as before); T/F answer the current step. Every step must be
// answered before checking, as before. Shared by the practice page and the guided demo, which
// passes notes (one per field) and its own onSubmit that posts nothing.
export default function ExerciseWorkspace({exercise,answers,onChoose,busy=false,onSubmit,submitLabel,submitClass='primary',notes=null,children}){
  const steps=exercise.intermediateSteps,total=steps.length+1,names=[...steps.map(s=>s.operationPath),'final'];
  // Opens at the first unanswered step, so answers restored after a refresh pick up where the
  // student left off (the final step when all are answered).
  const firstOpen=()=>{const i=names.findIndex(n=>!answers[n]);return i<0?names.length-1:i;};
  const [index,setIndex]=useState(firstOpen),[missing,setMissing]=useState(false);
  useEffect(()=>{setIndex(firstOpen());setMissing(false);},[exercise.exerciseId]);
  const isFinal=index===steps.length,name=names[index];
  useEffect(()=>{function shortcut(event){
    if(busy||event.altKey||event.ctrlKey||event.metaKey||event.repeat||document.querySelector('dialog[open]'))return;
    const target=event.target;
    if(target.isContentEditable||target.closest('textarea,select')||(target.tagName==='INPUT'&&target.type!=='radio'))return;
    const key=event.key.toLowerCase();if(key!=='t'&&key!=='f')return;
    event.preventDefault();onChoose(name,key==='t'?'true':'false');}
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);},[busy,name,onChoose]);
  function submit(event){
    event.preventDefault();if(busy)return;
    const first=names.findIndex(n=>!answers[n]);
    if(first>=0){setIndex(first);setMissing(true);return;}
    setMissing(false);onSubmit();
  }
  const Note=({field})=>notes?.[field]?<p className="demo-note" data-testid={`demo-note-${field}`}>{notes[field]}</p>:null;
  return <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 sm:p-9">
    <Note field="formula"/>
    <div className="overflow-x-auto py-4 text-center text-3xl" data-testid="exercise-formula"><SymbolFormula tex={exercise.formulaTex} highlight={isFinal?null:steps[index].formulaTex}/></div>
    <EnglishReading english={exercise.english}/>
    <Note field="values"/>
    <ValueChips assignment={exercise.variableAssignment}/>
    <form onSubmit={submit}><fieldset disabled={busy}>
      <Note field="steps"/>
      {steps.length>0&&<p className="mt-6 text-sm text-stone-600" data-testid="practice-step-note">{STEP_NOTES.practice}</p>}
      <fieldset key={name} className="answer-group step-card pop-card" data-answer={name} data-testid="current-step">
        <legend className="step-question"><span data-testid="step-counter">{EXERCISE_SCREEN.stepOf(index+1,total)}</span>: {isFinal?EXERCISE_SCREEN.finalQuestion:<>{EXERCISE_SCREEN.stepQuestion} <SymbolFormula tex={steps[index].formulaTex} legend={false}/>{steps[index].english&&<span data-testid="step-english">{EXERCISE_SCREEN.stepEnglish(steps[index].english)}</span>}?</>}</legend>
        <Note field="buttons"/>
        <div className="answer-options large">{['true','false'].map(v=><label key={v} className={`answer-choice ${answers[name]===v?'is-selected':''}`}>
          <input type="radio" name={name} value={v} checked={answers[name]===v} onChange={()=>onChoose(name,v)}/>
          <span className="choice-check" aria-hidden="true">{answers[name]===v?'✓':'○'}</span><span>{v==='true'?EXERCISE_SCREEN.trueLabel:EXERCISE_SCREEN.falseLabel}</span><kbd aria-hidden="true">{v==='true'?'T':'F'}</kbd></label>)}</div>
      </fieldset>
      <p className="mt-3 text-sm text-stone-500">{EXERCISE_SCREEN.shortcutHint}</p>
      {missing&&<p role="alert" className="error mt-3" data-testid="answer-every-step">{EXERCISE_SCREEN.answerEveryStep}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        {index>0&&<button type="button" className="secondary-action" onClick={()=>setIndex(i=>i-1)}>{EXERCISE_SCREEN.previous}</button>}
        {!isFinal&&<button type="button" className="primary" onClick={()=>setIndex(i=>i+1)}>{EXERCISE_SCREEN.next}</button>}
      </div>
      <p className="draft-note">{EXERCISE_SCREEN.draftNote}</p>
      <Note field="check"/>
      {isFinal&&<button className={submitClass} disabled={busy} type="submit">{submitLabel}</button>}
    </fieldset></form>
    {children}
  </section>;
}

// After a wrong answer: which step was wrong, then its correct value. From the rule engine's
// diagnosis (violation evidence: the step's path and expected value), or the final answer.
export function wrongStepOf(exercise,{violations=[],correctValue}){
  const order=[...exercise.intermediateSteps.map(s=>s.operationPath),'/'];
  const first=[...violations].filter(v=>order.includes(v.evidence?.operationPath))
    .sort((a,b)=>order.indexOf(a.evidence.operationPath)-order.indexOf(b.evidence.operationPath))[0];
  if(!first||first.evidence.operationPath==='/')return {final:true,correct:first?first.evidence.expectedValue:correctValue};
  const i=exercise.intermediateSteps.findIndex(s=>s.operationPath===first.evidence.operationPath);
  return {final:false,index:i,tex:exercise.intermediateSteps[i].formulaTex,correct:first.evidence.expectedValue};
}
export function WrongStep({wrong}){
  return <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4" data-testid="wrong-step">
    {wrong.final?<p className="font-semibold">{EXERCISE_SCREEN.wrongFinal}</p>
      :<p className="font-semibold">{EXERCISE_SCREEN.wrongStep(EXERCISE_SCREEN.stepName(wrong.index+1))} <SymbolFormula tex={wrong.tex} legend={false}/></p>}
    <p className="mt-1" data-testid="correct-value">{EXERCISE_SCREEN.correctValue(wrong.correct)}</p>
  </div>;
}
