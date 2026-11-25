import {useEffect,useState} from 'react';
import {assessmentApi} from '../api/client.js';
import {LESSONS} from '../content/learning-content.js';

// Practice-only lesson cards. Their text states truth rules, so it is served by the server only
// behind the practice lock (GET /exercises/lessons, 409 PRETEST_REQUIRED before the pre-test)
// and never bundled here. If the request fails or is locked, nothing is shown.
let cache=null;
export function useLessonCards(){
  const [cards,setCards]=useState(null);
  useEffect(()=>{let active=true;
    (cache??=assessmentApi.lessons().then(r=>r.cards).catch(error=>{cache=null;throw error;}))
      .then(c=>{if(active)setCards(c);}).catch(()=>{if(active)setCards([]);});
    return()=>{active=false;};},[]);
  return cards;
}
// A real table: caption, column headers, T/F cells (read aloud as "true"/"false"), the result
// column in bold. It scrolls sideways inside its box on narrow screens instead of the page.
export function TruthTable({table,formula}){
  const last=table.columns.length-1;
  return <div className="mt-2 max-w-full overflow-x-auto">
    <table className="truth-table border-collapse text-center text-sm" data-testid="truth-table">
      <caption className="sr-only">{LESSONS.tableCaption(formula)}</caption>
      <thead><tr>{table.columns.map((c,j)=><th key={c} scope="col" className={`border-b-2 border-stone-300 px-4 py-1.5 font-mono ${j===last?'font-bold border-l border-l-stone-200':'font-semibold'}`} data-result={j===last?'true':undefined}>{c}</th>)}</tr></thead>
      <tbody>{table.rows.map((row,i)=><tr key={i} className="border-b border-stone-100">{row.map((v,j)=><td key={j} className={`px-4 py-1.5 ${j===last?'font-bold border-l border-stone-200':''}`} data-result={j===last?'true':undefined}>
        <span aria-hidden="true">{v?LESSONS.valueT:LESSONS.valueF}</span><span className="sr-only">{v?LESSONS.spokenT:LESSONS.spokenF}</span></td>)}</tr>)}</tbody>
    </table></div>;
}
// lesson-cards-v2: the same four parts in the same order on every card (rule, truth table,
// example, common mistake), then the code example kept from v1.
export function LessonCard({card,open=false}){
  return <details className="lesson-card mt-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5" open={open} data-testid={`lesson-${card.operation}`}>
    <summary className="cursor-pointer font-semibold text-emerald-900">{LESSONS.title(card.operation)}</summary>
    <section data-part="rule"><h3 className="mt-4 text-sm font-semibold">{LESSONS.rule}</h3><p className="mt-1 leading-7">{card.rule}</p></section>
    <section data-part="truthTable"><h3 className="mt-4 text-sm font-semibold">{LESSONS.table}</h3><TruthTable table={card.truthTable} formula={card.formula}/></section>
    <section data-part="example"><h3 className="mt-4 text-sm font-semibold">{LESSONS.example}</h3><p className="mt-1 leading-7">{card.example}</p></section>
    <section data-part="commonMistake"><h3 className="mt-4 text-sm font-semibold">{card.mistakeLabel}</h3><p className="mt-1 leading-7">{card.commonMistake}</p></section>
    {card.code&&<section data-part="code"><h3 className="mt-4 text-sm font-semibold">{LESSONS.code}</h3><pre className="mt-1 overflow-x-auto rounded-lg bg-white p-3 text-xs"><code>{card.code}</code></pre></section>}
  </details>;
}
// One operation's card (practice exercise page, filtered Learn page), or all five.
export default function LessonCards({operation=null,open=false}){
  const cards=useLessonCards();
  if(!cards?.length)return null;
  const shown=operation?cards.filter(c=>c.operation===operation):cards;
  if(!shown.length)return null;
  return <section className="mt-6" data-testid="lesson-cards">
    {!operation&&<><h2 className="font-semibold">{LESSONS.allTitle}</h2><p className="mt-1 text-sm text-stone-600">{LESSONS.allIntro}</p></>}
    {shown.map(card=><LessonCard key={card.operation} card={card} open={open}/>)}
  </section>;
}
