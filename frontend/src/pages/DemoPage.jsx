import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import PracticeShell from '../components/PracticeShell.jsx';
import PracticeLocked,{isPracticeLocked} from '../components/PracticeLocked.jsx';
import ExerciseWorkspace,{WrongStep} from '../components/ExerciseWorkspace.jsx';
import {EXERCISE_SCREEN,DEMO_TEXT} from '../content/learning-content.js';

// The guided first exercise: the real practice screen with a note on each field. The demo
// (exercise, correct values and explanations) comes from GET /exercises/demo, behind the
// practice lock. Answers are checked here in the browser against those values: nothing is
// posted, saved, scored or counted, and no draft is kept.
export default function DemoPage(){
  const [demo,setDemo]=useState(null),[locked,setLocked]=useState(false),[failed,setFailed]=useState(false),[answers,setAnswers]=useState({}),[outcome,setOutcome]=useState(null);
  useEffect(()=>{let active=true;assessmentApi.demo().then(d=>{if(active)setDemo(d);}).catch(e=>{if(active)(isPracticeLocked(e)?setLocked:setFailed)(true);});return()=>{active=false;};},[]);
  const choose=useCallback((name,value)=>{setAnswers(previous=>({...previous,[name]:value}));setOutcome(null);},[]);
  function check(){
    const steps=demo.exercise.intermediateSteps;
    const names=[...steps.map(s=>s.operationPath),'final'];
    const first=names.findIndex(n=>answers[n]!==String(demo.answers[n]));
    if(first<0)return setOutcome({correct:true});
    const final=first===steps.length;
    setOutcome({correct:false,wrong:final?{final:true,correct:demo.answers.final}:{final:false,index:first,tex:steps[first].formulaTex,correct:demo.answers[names[first]]},
      explanation:demo.explanations[names[first]]});
  }
  return <PracticeShell>
    <Link to="/exercises" className="text-sm text-emerald-800 underline">{EXERCISE_SCREEN.back}</Link>
    <h1 className="mt-6 font-serif text-4xl">{DEMO_TEXT.title}</h1>
    <p className="notice mt-4" data-testid="demo-not-saved">{DEMO_TEXT.notSaved}</p>
    {locked&&<PracticeLocked/>}
    {failed&&<p role="alert" className="error mt-6">We could not load the guided example. Check your connection and try again.</p>}
    {demo&&<ExerciseWorkspace exercise={demo.exercise} answers={answers} onChoose={choose} onSubmit={check} submitLabel={EXERCISE_SCREEN.check} notes={DEMO_TEXT.fields}/>}
    {outcome&&<section className="mt-6 rounded-2xl border border-stone-200 bg-white p-7" aria-live="polite" data-testid="demo-result">
      {outcome.correct?<p className="font-semibold">{DEMO_TEXT.correct}</p>:<>
        <WrongStep wrong={outcome.wrong}/>
        <p className="explanation-panel mt-4 leading-7" data-testid="explanation">{outcome.explanation}</p></>}
      <p className="demo-note" data-testid="demo-note-feedback">{DEMO_TEXT.fields.feedback}</p>
      <Link className="primary mt-5 max-w-xs" data-testid="next-exercise" to="/exercises">{DEMO_TEXT.finish} <span aria-hidden="true">&#8594;</span></Link>
    </section>}
  </PracticeShell>;
}
