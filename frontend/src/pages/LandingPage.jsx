import {Link,Navigate} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import Formula from '../components/Formula.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import {SITE} from '../config/site.js';
import {LANDING,LANDING_READING,HOME_ABOUT} from '../content/learning-content.js';
import {OperationsTable} from '../components/GuideContent.jsx';

// Public landing page. Describes the system as it is: rule-based adaptive
// practice for the five logical connectives, with AI-assisted explanations.
const Section=({id,eyebrow,title,children,visual})=><section id={id} className="mx-auto grid max-w-5xl items-center gap-8 px-6 py-14 md:grid-cols-[1fr_auto]">
  <div><p className="eyebrow text-emerald-800">{eyebrow}</p><h2 className="mt-3 font-serif text-3xl text-emerald-950">{title}</h2><div className="mt-4 max-w-2xl space-y-3 leading-7 text-stone-600">{children}</div></div>
  {visual&&<div className="flex min-w-[10rem] items-center justify-center rounded-2xl bg-emerald-50 p-8 text-2xl text-emerald-900">{visual}</div>}
</section>;

export default function LandingPage(){
  const {session}=useAuth();
  if(session)return <Navigate to="/app" replace/>;
  return <div className="min-h-screen bg-stone-50">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-6 py-5 md:px-12">
      <span className="brand text-emerald-950"><span className="brand-mark" aria-hidden="true">&#8756;</span> {SITE.name}</span>
      <nav className="flex items-center gap-3 text-sm"><Link to="/login" className="rounded-lg px-4 py-2 hover:bg-white">Log in</Link><Link to="/register" className="rounded-lg border border-emerald-800 px-4 py-2 font-semibold text-emerald-900 hover:bg-white">Sign up</Link></nav>
    </header>
    <main>
      <section className="mx-auto max-w-5xl px-6 pb-6 pt-16" data-testid="hero">
        <p className="eyebrow text-emerald-800">THINK LOGICALLY. LEARN ADAPTIVELY.</p>
        <h1 className="mt-4 font-serif text-5xl text-emerald-950">Build your propositional logic foundations, one step at a time.</h1>
        <p className="mt-5 max-w-2xl leading-7 text-stone-600">A rule-based adaptive practice system with AI-assisted explanations. It checks every answer with fixed logic rules, spots the specific mistake, and gives you practice aimed at it.</p>
        <Link to="/register" className="primary mt-6 max-w-xs">Start learning <span aria-hidden="true">&#8594;</span></Link>
      </section>
      <Section id="about" eyebrow={HOME_ABOUT.title.toUpperCase()} title={HOME_ABOUT.title}>
        <p>{HOME_ABOUT.propositions}</p>
        <p>{HOME_ABOUT.letters}</p>
        <p>{HOME_ABOUT.operationsIntro}</p>
        <OperationsTable/>
        <h3 className="mt-6 font-semibold">{HOME_ABOUT.flowTitle}</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-6" data-testid="session-flow">{HOME_ABOUT.flow.map(f=><li key={f.step}><strong>{f.step}:</strong> {f.text}</li>)}</ol>
      </Section>
      <Section id="what" eyebrow="1 · WHAT IS PROPOSITIONAL LOGIC?" title="Statements that are true or false, and how they combine."
        visual={<Formula tex={String.raw`p \rightarrow q`}/>}>
        <p>{LANDING.propositionIntro}</p>
        <p>{LANDING_READING}</p>
      </Section>
      <Section id="computing" eyebrow="2 · WHY IT MATTERS IN COMPUTER STUDIES" title="The logic behind every condition you write."
        visual={<code className="text-base">if (a &amp;&amp; !b)</code>}>
        <p>{LANDING.computing}</p>
        <p>Reading a condition correctly is the difference between code that works and a subtle bug.</p>
      </Section>
      <Section id="thinking" eyebrow="3 · WHY IT MATTERS FOR CRITICAL THINKING" title="Clear reasoning starts with clear logic."
        visual={<Formula tex={String.raw`\neg(p \land q)`}/>}>
        <p>Knowing exactly when a statement is true helps you judge arguments, avoid jumping to conclusions, and notice when a claim doesn't follow.</p>
      </Section>
      <Section id="different" eyebrow="4 · WHAT MAKES THIS SYSTEM DIFFERENT" title="Rule-based adaptive remediation, with AI to explain.">
        <p>Every answer is checked by fixed logic rules, not by AI. When you make a mistake, the system identifies which rule was misapplied and adjusts your practice: extra exercises, an easier level when needed, and targeted review for patterns that repeat.</p>
        <p>AI only writes short explanations of your mistakes. It never grades you and is never used in the pre-test or post-test.</p>
      </Section>
      <Section id="start" eyebrow="5 · HOW IT WORKS" title="Four steps to get started.">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Create an account and review the privacy and research information.</li>
          <li>Take the pre-test so your starting point is recorded.</li>
          <li>{LANDING.stepPractice}</li>
          <li>Track your progress, review your mistakes, and take the post-test.</li>
        </ol>
        <Link to="/register" className="primary mt-4 max-w-xs">Start learning <span aria-hidden="true">&#8594;</span></Link>
      </Section>
    </main>
    <SiteFooter/>
  </div>;
}
