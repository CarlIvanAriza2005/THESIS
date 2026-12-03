import {useCallback,useEffect,useRef,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import PracticeShell from '../components/PracticeShell.jsx';
import NotationGlossary from '../components/NotationGlossary.jsx';
import LessonCards from '../components/LessonCards.jsx';
import PracticeLocked,{isPracticeLocked} from '../components/PracticeLocked.jsx';
import ExerciseWorkspace,{WrongStep,wrongStepOf} from '../components/ExerciseWorkspace.jsx';
import {EXERCISE_SCREEN,DEMO_TEXT,PRACTICE,operationLabel,levelLabel} from '../content/learning-content.js';
import ExplanationRating from '../components/ExplanationRating.jsx';
import {useAnswerDrafts} from '../context/AnswerDraftContext.jsx';

// Backticks in annotation examples mark code; render those spans as <code>.
function CodeText({text}){return text.split('`').map((part,i)=>i%2?<code key={i} className="rounded bg-stone-100 px-1 text-[0.9em]">{part}</code>:part);}
// General concept note from a known template's annotation. Kept separate from the
// AI explanation and the next-step guidance; it describes the formula, not the student.
function AboutFormula({about}){return <section data-testid="about-formula" className="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-7" aria-labelledby="about-formula-heading"><h2 id="about-formula-heading" className="font-serif text-2xl">About this formula</h2><p className="mt-1 text-xs text-stone-500">A general concept note for this kind of formula. It does not diagnose your answer.</p><p className="mt-4 font-semibold">{about.concept}</p><p className="mt-2 leading-7 text-stone-700">{about.explanation}</p>{about.computerStudiesExample&&<p className="mt-3 text-sm leading-6 text-stone-600"><span className="font-semibold">In code: </span><CodeText text={about.computerStudiesExample}/></p>}</section>;}

// The verdict and AI explanation open in a pop-up right after "Check answer", so the student
// does not have to scroll. It opens once per attempt; Close (or Esc) hides it and the
// "Show result and explanation again" button on the page reopens it.
function ResultDialog({children}){
  const dialog=useRef(null);
  useEffect(()=>{const d=dialog.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close();};},[]);
  return <dialog ref={dialog} className="ux-dialog result-dialog" aria-labelledby="result-heading" aria-live="polite" data-testid="result">
    <p className="eyebrow mb-3 text-stone-500">SYSTEM VERDICT &middot; RULE-BASED ASSESSMENT</p>
    {children}
    <button type="button" className="secondary-action" data-testid="close-result" onClick={()=>dialog.current.close()}>Close</button>
  </dialog>;
}

// The next exercise after this one: same logic operation, at the student's current level when
// there is one, in catalog order (wrapping). A suggestion only; the whole library stays open.
function pickNext(exercises,current,result){
  const same=exercises.filter(e=>e.targetConnective===result.targetConnective);
  const atLevel=same.filter(e=>e.difficultyLevel===result.currentDifficulty);
  const list=atLevel.length>1?atLevel:same.length>1?same:exercises;
  const i=list.findIndex(e=>e.exerciseId===current);
  const next=list[(i+1)%list.length];
  return next&&next.exerciseId!==current?next.exerciseId:null;
}

export default function ExercisePage(){
  const {exerciseId}=useParams();const drafts=useAnswerDrafts();
  const [exercise,setExercise]=useState(null),[loadError,setLoadError]=useState(''),[reload,setReload]=useState(0),[answers,setAnswers]=useState({}),[busy,setBusy]=useState(false),[result,setResult]=useState(null),[feedback,setFeedback]=useState(null),[about,setAbout]=useState(null),[suggested,setSuggested]=useState([]),[error,setError]=useState(''),[diagnostic,setDiagnostic]=useState(null),[nextId,setNextId]=useState(null);
  const sequence=useRef(0);
  useEffect(()=>{const current=++sequence.current;setExercise(null);setLoadError('');setAnswers(drafts.read(exerciseId));setResult(null);setFeedback(null);setAbout(null);setSuggested([]);setError('');setBusy(false);setDiagnostic(null);setNextId(null);
    assessmentApi.exercise(exerciseId).then(e=>{if(current===sequence.current)setExercise(e);}).catch(e=>{if(current===sequence.current)setLoadError(isPracticeLocked(e)?'locked':e.message==='Exercise not found.'?'This exercise is no longer available. Choose another from the library.':'We could not load this exercise. Check your connection and try again.');});
    return()=>{sequence.current++;};},[exerciseId,reload]);
  async function submit(){if(busy)return;const current=++sequence.current;setBusy(true);setError('');setResult(null);setFeedback(null);setAbout(null);setSuggested([]);setDiagnostic(null);setNextId(null);
    try{const saved=await assessmentApi.submit(exerciseId,{finalValue:answers.final,intermediateValues:exercise.intermediateSteps.map(step=>({operationPath:step.operationPath,value:answers[step.operationPath]}))});
      if(current!==sequence.current)return;drafts.clear(exerciseId);setResult(saved);
      assessmentApi.exercises().then(({exercises})=>{if(current===sequence.current)setNextId(pickNext(exercises,exerciseId,saved));}).catch(()=>{});
      assessmentApi.aboutFormula(saved.attemptId).then(note=>{if(current===sequence.current&&note?.status==='available'&&note.about)setAbout(note.about);}).catch(()=>{});
      if(['assign-practice','drop-difficulty'].includes(saved.remediation?.action))assessmentApi.practiceRecommendations(saved.attemptId).then(rec=>{if(current===sequence.current&&rec?.status==='targeted'&&Array.isArray(rec.exercises))setSuggested(rec.exercises);}).catch(()=>{});
      setFeedback({status:'checking'});let found;
      try{found=await assessmentApi.diagnostics(saved.attemptId);}catch{if(current===sequence.current)setFeedback({status:'unavailable'});return;}
      if(current!==sequence.current)return;setDiagnostic(found);
      if(found.violations.length){setFeedback({status:'loading'});try{const explanation=await assessmentApi.explanation(saved.attemptId);if(current===sequence.current)setFeedback(explanation);}catch{if(current===sequence.current)setFeedback({status:'unavailable'});}}
      else setFeedback({status:'not-applicable'});
    }catch{if(current===sequence.current)setError('We could not confirm your submission. It may have been saved. Check your connection before submitting again.');}
    finally{if(current===sequence.current)setBusy(false);}}
  // The draft is saved outside the state update (saving inside it made React warn about updating
  // one component while rendering another).
  const choose=useCallback((name,value)=>{setAnswers(previous=>({...previous,[name]:value}));drafts.set(exerciseId,name,value);},[drafts,exerciseId]);
  const action=result?.remediation?.action;
  const profile=result?.remediation?.profile?.type;
  const profileMessage=profile==='persistent-misconception'?PRACTICE.repeatedPattern(result.targetConnective):profile==='targeted-refresher'?PRACTICE.refresher(result.targetConnective):profile==='introductory'?PRACTICE.introductory(result.targetConnective):'';
  // Evaluator fix (2026-11-30): a right final value with a wrong step is not shown as plain
  // "Correct". Scoring is unchanged (final value only); the label and messages say a step was wrong.
  const stepWrong=result?.isCorrect===true&&(result.hasStepErrors===true||diagnostic?.violations?.length>0);
  const nextMessage=stepWrong?'Your final answer is right, but one of your steps is wrong. Check the step marked in the result, then try another question.':action==='drop-difficulty'?PRACTICE.dropDifficulty(result.currentDifficulty):action==='advance'?'You corrected your answer. You can move on to another question.':action==='assign-practice'?PRACTICE.assignPractice(result.targetConnective,result.currentDifficulty):result?.isCorrect?'That answer is correct. Try another question when you are ready.':'Review your answer and try again.';
  const located=(result?.isCorrect===false||stepWrong)&&diagnostic?wrongStepOf(exercise,diagnostic):null;
  const wrong=located&&!(stepWrong&&located.final)?located:null;
  const verdict=result?.isCorrect===false?'Not quite right':stepWrong?'Final answer correct, but a step is wrong':result?.isCorrect===true?'Correct':'Answer not scored';
  return <PracticeShell>
    <div className="flex flex-wrap items-center justify-between gap-3"><Link to="/exercises" className="text-sm text-emerald-800 underline">{EXERCISE_SCREEN.back}</Link>{!loadError&&<Link to="/practice/demo" className="text-sm text-emerald-800 underline" data-testid="demo-link">{DEMO_TEXT.link}</Link>}</div>
    {!exercise&&!loadError&&<p role="status" className="notice mt-8">Loading exercise...</p>}
    {loadError==='locked'&&<PracticeLocked/>}
    {loadError&&loadError!=='locked'&&<div role="alert" className="error mt-8">{loadError}<button className="block underline mt-3" onClick={()=>setReload(n=>n+1)}>Try loading again</button></div>}
    {exercise&&<>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-semibold text-emerald-900"><span>{operationLabel(exercise.targetConnective)}</span> &middot; {levelLabel(exercise.difficultyLevel)}</p><NotationGlossary/></div>
      <LessonCards operation={exercise.targetConnective}/>
      <h1 className="mt-3 font-serif text-4xl">{EXERCISE_SCREEN.heading}</h1>
      <ExerciseWorkspace exercise={exercise} answers={answers} onChoose={choose} busy={busy} onSubmit={submit}
        submitLabel={busy?EXERCISE_SCREEN.checking:result?EXERCISE_SCREEN.again:EXERCISE_SCREEN.check} submitClass={result?'secondary-action':'primary'}>
        {error&&<p role="alert" className="error mt-5">{error}</p>}
      </ExerciseWorkspace>
      {result&&<ResultDialog key={result.attemptId}>
        <h2 id="result-heading" className="font-serif text-3xl" data-testid="verdict">{verdict}</h2>
        {wrong&&<WrongStep wrong={wrong}/>}
        {['checking','loading'].includes(feedback?.status)&&<p role="status" className="notice mt-5">{feedback.status==='loading'?'Preparing your explanation...':'Loading your feedback...'}</p>}
        {feedback?.explanation&&<div className="explanation-panel"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">{`${stepWrong?'What went wrong in my steps?':'Why was I wrong?'} · ${feedback.status==='reviewed'?'Reviewed feedback':'AI explanation'}`}</p><p className="mt-1 text-xs text-stone-500">Learning support &middot; separate from your system score</p><p data-testid="explanation" className="mt-2 leading-7">{feedback.explanation}</p><ExplanationRating key={result.attemptId} attemptId={result.attemptId}/></div>}
        {feedback?.status==='unavailable'&&<p role="status" className="notice mt-5">Your answer is saved, but an explanation is unavailable right now. You can review your steps or continue practicing.</p>}
        {nextId&&<Link className="primary mt-5 max-w-xs" data-testid="next-exercise" to={`/exercises/${nextId}`}>{EXERCISE_SCREEN.nextExercise} <span aria-hidden="true">&#8594;</span></Link>}
      </ResultDialog>}
      {result&&<section className="mt-6 rounded-2xl border border-stone-200 bg-white p-7" data-testid="next-step">
        <div><button type="button" className="text-sm font-semibold text-emerald-800 underline" data-testid="show-result" onClick={()=>document.querySelector('[data-testid="result"]')?.showModal()}>Show result and explanation again</button></div>
        <div className="mt-4 border-t border-stone-100 pt-5"><h3 className="font-semibold">Your next step</h3><p className="mt-2 leading-7 text-stone-600">{nextMessage}</p>
          {profileMessage&&<p data-testid="remediation-profile" className="mt-2 leading-7 text-stone-600">{profileMessage}</p>}
          <p className="mt-3 text-sm text-stone-500">{result.mastery.sufficientEvidence?PRACTICE.progressLine(result.mastery.correctCount,result.mastery.scoredCount,result.mastery.mastered):PRACTICE.buildingLine(result.mastery.scoredCount)}{result.difficultyLevel===1?PRACTICE.warmUpNote:''}</p>
          {suggested.length>0&&<div data-testid="suggested-practice" className="mt-4"><p className="text-sm font-semibold">Suggested practice</p><p className="text-sm text-stone-500">These exercises practice a pattern that appeared in several of your recent answers.</p><ul className="mt-2 space-y-1">{suggested.map((s,i)=><li key={s.exerciseId}><Link className="text-emerald-800 underline" to={`/exercises/${s.exerciseId}`}>{PRACTICE.suggestedLink(i+1,s.targetConnective,s.difficultyLevel)}</Link></li>)}</ul></div>}
          <Link className={nextId?"secondary-action mt-4 inline-block":"primary"} to={`/exercises?connective=${result.targetConnective}&level=${result.currentDifficulty}`}>Find another practice exercise</Link></div>
      </section>}
      {result&&about&&<AboutFormula about={about}/>}
    </>}
  </PracticeShell>;
}
