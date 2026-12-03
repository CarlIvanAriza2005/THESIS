import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {assessmentApi} from '../api/client.js';
import PracticeShell from '../components/PracticeShell.jsx';
import PracticeLocked from '../components/PracticeLocked.jsx';
import FocusAreas from '../components/FocusAreas.jsx';
import JourneyTracker,{GuideCard} from '../components/JourneyTracker.jsx';
import {useAuth} from '../context/AuthContext.jsx';
import {DASHBOARD,NEXT_ACTIONS,QUICK_SIGN_IN} from '../content/learning-content.js';

// Home dashboard. The main action is chosen by server-side rules (/dashboard);
// this page only displays it. Practice is locked by the server until the pre-test is
// submitted (practiceOpen false); the page explains that and locks nothing itself.
export default function HomePage(){
  const {session}=useAuth();
  const [data,setData]=useState(null),[error,setError]=useState(false);
  useEffect(()=>{let active=true;assessmentApi.dashboard().then(d=>{if(active)setData(d);}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[]);
  const name=data?.fullName?.split(/\s+/)[0];
  const s=data?.summary;
  return <PracticeShell>
    <p className="eyebrow text-emerald-800">YOUR WORKSPACE</p>
    <h1 className="mt-3 font-serif text-4xl text-emerald-950" data-testid="greeting">{name?`Welcome back, ${name}!`:'Welcome back!'}</h1>
    {session?.number&&<p className="notice mt-3" data-testid="student-number">{QUICK_SIGN_IN.number(session.number)}</p>}
    {!data&&!error&&<p role="status" className="notice mt-8">Loading your dashboard...</p>}
    {error&&<div className="mt-8 rounded-2xl border border-stone-200 bg-white p-6"><p className="text-stone-600">We could not load your dashboard right now.</p><Link className="primary max-w-xs" to="/exercises">Go to practice</Link></div>}
    {data&&<>
      <p className="mt-3 text-stone-600" data-testid="status-line">{s.mastered===s.total?DASHBOARD.statusAll(s.total):DASHBOARD.status(s.mastered,s.total,s.practiced)}</p>
      <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-8">
        <p className="text-sm font-semibold text-stone-500">Your next step</p>
        <Link data-testid="main-action" className="primary max-w-xs" to={data.nextAction.to}>{NEXT_ACTIONS[data.nextAction.action]??data.nextAction.action} <span aria-hidden="true">&#8594;</span></Link>
        {/* After the pre-test the post-test is one click away here too, whatever the main action is. */}
        {!data.assessmentsOff&&s.tests.pretest&&!s.tests.posttest&&!['take-posttest','continue-test'].includes(data.nextAction.action)&&
          <Link data-testid="home-take-posttest" className="secondary-action mt-3 max-w-xs text-center" to="/tests?start=posttest">Take the post-test</Link>}
        {data.practiceOpen===false&&<PracticeLocked action={false}/>}
      </section>
      {/* ASSESSMENTS=off on the server: the test and task steps are hidden. */}
      {!data.assessmentsOff&&<JourneyTracker summary={s} tasksSubmitted={data.tasksSubmitted}/>}
      <FocusAreas areas={data.focus}/>
      <GuideCard/>
      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-stone-200 bg-white p-5"><p className="text-3xl font-semibold">{s.mastered}/{s.total}</p><p className="text-sm text-stone-500">{DASHBOARD.gotItCount}</p></div>
        <div className="rounded-xl border border-stone-200 bg-white p-5"><p className="text-3xl font-semibold">{data.needsAttention.length}</p><p className="text-sm text-stone-500">Topics to review</p></div>
        {!data.assessmentsOff&&<div className="rounded-xl border border-stone-200 bg-white p-5"><p className="text-sm">Pre-test: <strong>{s.tests.pretest?'Done':'Not taken'}</strong></p><p className="mt-1 text-sm">Post-test: <strong>{s.tests.posttest?'Done':'Not taken'}</strong></p><Link className="mt-2 inline-block text-sm text-emerald-800 underline" to="/tests">Tests</Link></div>}
      </section>
      {data.needsAttention.length>0&&<section className="mt-6 rounded-xl border border-stone-200 bg-white p-6" data-testid="needs-attention">
        <h2 className="font-semibold">Needs attention</h2>
        <ul className="mt-3 space-y-2">{data.needsAttention.map((item,i)=><li key={i}><Link className="text-emerald-800 underline" to={item.to}>{DASHBOARD.needsAttention(item)}</Link>{item.accuracy!=null&&<span className="ml-2 text-sm text-stone-500">({Math.round(item.accuracy*100)}% recent accuracy)</span>}</li>)}</ul>
      </section>}
      <Link className="mt-6 inline-block text-sm text-emerald-800 underline" to="/progress">See your full progress</Link>
    </>}
  </PracticeShell>;
}
