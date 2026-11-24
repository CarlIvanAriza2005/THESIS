import {GUIDE,OPERATIONS,OPERATION_ORDER,SYMBOL_SHEET,SYMBOL_SHEET_PAGE} from '../content/learning-content.js';

// The five logic operations: symbol, name, how to read it, code form. No truth rules, so it is
// safe before and during tests (guide, symbol sheet, landing page).
export function OperationsTable({caption}){
  return <div className="overflow-x-auto"><table className="operations-table mt-4 w-full text-left text-sm" data-testid="operations-table">
    {caption&&<caption className="mb-2 text-left font-semibold">{caption}</caption>}
    <thead><tr>{SYMBOL_SHEET.columns.map(c=><th key={c} scope="col" className="border-b border-stone-300 py-2 pr-4">{c}</th>)}</tr></thead>
    <tbody>{OPERATION_ORDER.map(key=>{const o=OPERATIONS[key];return <tr key={key} className="border-b border-stone-100">
      <td className="py-2 pr-4 text-xl">{o.symbol}</td><td className="py-2 pr-4">{o.name} <span className="text-stone-500">({o.formalName})</span></td>
      <td className="py-2 pr-4">{o.read}</td><td className="py-2 pr-4">{o.code?<code>{o.code}</code>:<span className="text-stone-500">{o.codeNote??SYMBOL_SHEET_PAGE.noCode}</span>}</td></tr>;})}</tbody>
  </table></div>;
}

// The "Before you start" guide. Shown identically before the pre-test and the post-test, and
// from the Learn page. Text from learning-content.js; no truth values, no rules.
export default function GuideContent(){
  return <div data-testid="guide">
    <h2 className="font-serif text-3xl">{GUIDE.title}</h2>
    {GUIDE.sections.map(section=><section key={section.id} className="mt-6" data-testid={`guide-${section.id}`}>
      <h3 className="text-lg font-semibold">{section.heading}</h3>
      {section.body.map((text,i)=><p key={i} className="mt-2 leading-7 text-stone-700">{text}</p>)}
      {section.examples&&<ul className="mt-2 space-y-1">{section.examples.map(([letter,text])=><li key={letter}><strong>{letter}</strong> = "{text}"</li>)}</ul>}
      {section.table==='operations'&&<OperationsTable/>}
      {section.steps&&<ol className="mt-2 list-decimal space-y-1 pl-6">{section.steps.map((step,i)=><li key={i}>{step}</li>)}</ol>}
    </section>)}
  </div>;
}
