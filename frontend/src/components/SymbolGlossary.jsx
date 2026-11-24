import {useRef} from 'react';
import {OperationsTable} from './GuideContent.jsx';
import {GLOSSARY,operationLabel} from '../content/learning-content.js';

// The safe glossary: symbol, name, how to read it, code form. No truth rules, so it is used on
// test pages and matches the guide. meanings (practice only) come from the server.
export default function SymbolGlossary({meanings=null,closeLabel=GLOSSARY.closePractice}){
  const dialog=useRef(null);
  return <>
    <button type="button" className="glossary-link" aria-label={GLOSSARY.buttonLabel} onClick={()=>dialog.current.showModal()}><span aria-hidden="true">?</span> {GLOSSARY.button}</button>
    <dialog ref={dialog} className="ux-dialog" aria-labelledby="glossary-title" data-testid="glossary">
      <h2 id="glossary-title" className="font-serif text-3xl">{GLOSSARY.title}</h2>
      <OperationsTable/>
      {meanings?.length>0&&<section className="mt-5" data-testid="glossary-meanings"><h3 className="font-semibold">{GLOSSARY.meanings}</h3>
        <dl className="mt-2">{meanings.map(m=><div key={m.operation} className="glossary-row"><dt><strong>{operationLabel(m.operation)}</strong></dt><dd>{m.meaning}</dd></div>)}</dl></section>}
      <button type="button" className="primary" onClick={()=>dialog.current.close()}>{closeLabel}</button>
    </dialog>
  </>;
}
