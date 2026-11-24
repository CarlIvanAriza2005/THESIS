import {useEffect,useState} from 'react';
import {assessmentApi} from '../api/client.js';
import {LESSONS,MISTAKES} from '../content/learning-content.js';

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
export function LessonCard({card,open=false}){
  const value=v=>v?LESSONS.valueT:LESSONS.valueF;
  return <details className="lesson-card mt-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5" open={open} data-testid={`lesson-${card.operation}`}>
    <summary className="cursor-pointer font-semibold text-emerald-900">{LESSONS.title(card.operation)}</summary>
    <h3 className="mt-4 text-sm font-semibold">{LESSONS.meaning}</h3><p className="mt-1 leading-7">{card.meaning}</p>
    <h3 className="mt-4 text-sm font-semibold">{LESSONS.example}</h3><p className="mt-1 leading-7">{card.example}</p>
    <h3 className="mt-4 text-sm font-semibold">{LESSONS.table}</h3>
    <table className="mt-2 text-center text-sm" data-testid="truth-table"><thead><tr>{card.truthTable.columns.map(c=><th key={c} scope="col" className="border-b border-stone-300 px-3 py-1">{c}</th>)}</tr></thead>
      <tbody>{card.truthTable.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j} className="px-3 py-1">{value(v)}</td>)}</tr>)}</tbody></table>
    <h3 className="mt-4 text-sm font-semibold">{LESSONS.code}</h3><pre className="mt-1 overflow-x-auto rounded-lg bg-white p-3 text-xs"><code>{card.code}</code></pre>
    <h3 className="mt-4 text-sm font-semibold">{LESSONS.mistake}</h3><p className="mt-1 leading-7">{MISTAKES[card.mistake]} {card.mistakeNote}</p>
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
