import {useEffect,useState} from 'react';
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';
import {apiRequest} from '../api/client.js';
import {useAuth} from '../context/AuthContext.jsx';
import {studentKey,testAnswerStore} from '../api/test-answer-store.js';
import {PretestFocus} from '../components/FocusAreas.jsx';
import {STEP_NOTES,TEST_RESULTS,TESTS,GLOSSARY} from '../content/learning-content.js';
import SymbolGlossary from '../components/SymbolGlossary.jsx';
import GuideContent from '../components/GuideContent.jsx';
import TestRunner from '../components/TestRunner.jsx';

// Carry-over (2026-11-29): questions already answered on the student's earlier version of this test
// come with carried: true. Only the others are asked; positions maps them back to the full test.
// Answers kept in this browser are keyed by question number, so a session with carried questions
// uses its own slot: answers saved for the full-length version can never land on the wrong question.
const draftId=(sessionId,value)=>value?.carriedCount>0?`${sessionId}:new`:sessionId;
const openQuestions=exercises=>{const positions=[];const list=exercises.filter((e,i)=>e.carried?false:(positions.push(i),true));return {list,positions};};
function TestShell({children}) {const {logout}=useAuth();return <div className="min-h-screen bg-[#f7f8f3]"><header className="practice-header"><Link to="/tests" className="brand">Logic Lab · Test</Link><div className="flex items-center gap-6"><Link to="/app" data-testid="header-home">Home</Link><button type="button" onClick={logout}>Sign out</button></div></header><main className="test-page mx-auto max-w-3xl px-6 py-10">{children}</main></div>;}
export default function TestPage({results=false}) {
  const {sessionId}=useParams(),navigate=useNavigate(),{session}=useAuth(),student=studentKey(session);
  // /tests?start=posttest (from the pre-test results and Home) opens that test's guide directly, no scrolling.
  const [search]=useSearchParams(),startKind=search.get('start');
  const [data,setData]=useState(null),[sets,setSets]=useState([]),[posttestLocked,setPosttestLocked]=useState(false),[guideFor,setGuideFor]=useState(null),[active,setActive]=useState(null),[answers,setAnswers]=useState({}),[restored,setRestored]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{let current=true;setData(null);setError('');setAnswers({});setRestored(0);
    const load=async()=>{try{
      if(sessionId){const value=await apiRequest(`/tests/sessions/${sessionId}${results?'/results':''}`);if(current){
        if(value.status==='submitted'){testAnswerStore.clear(student,sessionId);testAnswerStore.clear(student,`${sessionId}:new`);}
        if(!results&&value.status==='submitted')navigate(`/tests/sessions/${sessionId}/results`,{replace:true});
        else{if(!results&&Array.isArray(value.exercises)){const saved=testAnswerStore.read(student,draftId(sessionId,value),openQuestions(value.exercises).list);setAnswers(saved);setRestored(Object.keys(saved).length);}setData(value);}}}
      else {const [catalog,ongoing]=await Promise.all([apiRequest('/tests/sets'),apiRequest('/tests/active')]);if(current){setSets(catalog.testSets);setPosttestLocked(Boolean(catalog.posttestLocked));setActive(ongoing.sessionId);setData({});
        const wanted=startKind&&!ongoing.sessionId?catalog.testSets.find(set=>set.kind===startKind):null;if(wanted)setGuideFor(wanted.id);}}
    }catch(e){if(current)setError(e.message);}};load();return()=>{current=false;};
  },[sessionId,results,navigate,student,startKind]);
  // Keep unsubmitted answers in this browser (see test-answer-store.js); the server sees nothing until submit.
  const inProgress=Boolean(sessionId&&!results&&data?.sessionId===sessionId&&Array.isArray(data?.exercises));
  useEffect(()=>{if(inProgress)testAnswerStore.write(student,draftId(sessionId,data),answers);},[answers,inProgress,student,sessionId,data]);
  async function start(testSetId){setBusy(true);setError('');try{const session=await apiRequest('/tests/sessions',{body:{testSetId}});navigate(`/tests/sessions/${session.sessionId}${session.status==='submitted'?'/results':''}`);}catch(e){setError(e.message);}finally{setBusy(false);}}
  // timing: optional per-question timing from TestRunner (research only; never shown or scored).
  async function submit(timing){setBusy(true);setError('');try{
    const {list,positions}=openQuestions(data.exercises);
    const fullTiming=timing?.map(t=>({...t,position:positions[t.position]}));
    await apiRequest(`/tests/sessions/${sessionId}/submit`,{body:{answers:list.map((exercise,i)=>({exerciseId:exercise.exerciseId,response:{finalValue:answers[`${i}:final`],intermediateValues:exercise.intermediateSteps.map(step=>({operationPath:step.operationPath,value:answers[`${i}:${step.operationPath}`]}))}})),...(fullTiming?{timing:fullTiming}:{})}});
    testAnswerStore.clear(student,sessionId);testAnswerStore.clear(student,`${sessionId}:new`);
    navigate(`/tests/sessions/${sessionId}/results`,{replace:true});
  }catch(e){setError(`${e.message} If your submission was already received, open the results to confirm.`);}finally{setBusy(false);}}
  return <TestShell><h1 className="font-serif text-4xl">{results?'Test results':sessionId?'Test in progress':TESTS.title}</h1>
    {sessionId&&!results&&<p className="notice mt-6" data-testid="test-in-progress-notice">You are taking a test — feedback will not be shown until you finish. Answer every question, then submit the complete test. Test answers do not change your practice progress.</p>}
    {sessionId&&!results&&<p className="mt-4 text-sm text-stone-600" data-testid="test-step-note">{STEP_NOTES.test}</p>}{sessionId&&!results&&<div className="mt-3"><SymbolGlossary closeLabel={GLOSSARY.closeTest}/></div>}
    {error&&<p role="alert" className="error">{error}</p>}{!data&&!error&&<p role="status" className="mt-6">Loading test…</p>}
    {data&&results&&data.status==='submitted'&&typeof data.correct==='number'&&<section className="mt-8 rounded-xl border bg-white p-8"><p data-testid="results-kind">{TESTS.kind[data.kind]??data.kind}</p><h2 className="mt-5 text-3xl font-semibold" data-testid="results-score">{data.converted?TEST_RESULTS.score(data.converted.correct,data.converted.total):TEST_RESULTS.score(data.correct,data.total)}</h2>{data.converted&&<p className="mt-2 text-sm text-stone-600" data-testid="results-converted-note">{TEST_RESULTS.convertedNote(data.correct,data.total)}</p>}<p className="mt-4">{TEST_RESULTS.submitted}</p>{data.kind==='pretest'&&<Link className="primary" data-testid="take-posttest" to="/tests?start=posttest">Take the post-test</Link>}{data.kind==='posttest'&&<Link className="primary" to={`/cta/${sessionId}`}>Continue to CTA tasks</Link>}<Link className="primary" to="/tests">Return to tests</Link><Link className="mt-5 block underline" to="/app">Return to practice home</Link></section>}
    {data&&results&&data.status==='submitted'&&data.kind==='pretest'&&<PretestFocus/>}
    {data&&!sessionId&&<div className="mt-8 space-y-4">{active&&<Link className="primary" to={`/tests/sessions/${active}`}>{TESTS.resume}</Link>}{!sets.length&&<p>{TESTS.noneYet}</p>}{posttestLocked&&<p className="notice" data-testid="posttest-locked">The post-test will appear here after you submit the pre-test. Your facilitator will tell you when to take it.</p>}{!guideFor&&sets.map(set=><section key={set.id} className="rounded-xl border bg-white p-6" data-testid={`test-set-${set.kind}`}><h2 className="text-xl font-semibold">{TESTS.kind[set.kind]??set.kind}</h2><p className="mt-2">{TESTS.questions(set.count)}</p><button className="primary" disabled={busy||Boolean(active)} onClick={()=>setGuideFor(set.id)}>{TESTS.start}</button></section>)}{guideFor&&<section className="rounded-xl border bg-white p-6 sm:p-8" data-testid="pre-test-guide"><p className="notice">{TESTS.guideIntro}</p><div className="mt-6"><GuideContent/></div><button className="primary" disabled={busy} onClick={()=>start(guideFor)}>{TESTS.guideConfirm}</button><button type="button" className="mt-3 block text-sm underline" onClick={()=>setGuideFor(null)}>{TESTS.guideBack}</button></section>}</div>}
    {data&&data.sessionId===sessionId&&Array.isArray(data.exercises)&&sessionId&&!results&&<>{data.carriedCount>0&&<p className="notice mt-6" data-testid="carried-notice">Your answers to {data.carriedCount} questions from your earlier test are kept. Answer the {data.exercises.length-data.carriedCount} new questions to finish this test.</p>}<TestRunner key={sessionId} exercises={openQuestions(data.exercises).list} answers={answers} setAnswers={setAnswers} busy={busy} restored={restored} onSubmit={submit} error={error}
      resultsLink={<Link className="block mt-4 underline" to={`/tests/sessions/${sessionId}/results`}>Check whether results are available</Link>}/></>}
  </TestShell>;
}
