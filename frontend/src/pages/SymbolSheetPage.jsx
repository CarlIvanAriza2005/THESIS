import {useNavigate} from 'react-router-dom';
import {OperationsTable} from '../components/GuideContent.jsx';
import {SYMBOL_SHEET,SYMBOL_SHEET_PAGE} from '../content/learning-content.js';

// Printable one-page symbol sheet: symbol, name, how to read it, code form. Public (no rules),
// no navigation chrome; the buttons are hidden when printing.
export default function SymbolSheetPage(){
  const navigate=useNavigate();
  return <main className="symbol-sheet mx-auto max-w-3xl bg-white px-6 py-10 text-stone-900" data-testid="symbol-sheet">
    <div className="no-print mb-6 flex gap-4">
      <button type="button" className="primary max-w-xs" onClick={()=>window.print()}>{SYMBOL_SHEET_PAGE.print}</button>
      <button type="button" className="text-sm text-emerald-800 underline" onClick={()=>window.history.length>1?navigate(-1):navigate('/')}>{SYMBOL_SHEET_PAGE.back}</button>
    </div>
    <h1 className="font-serif text-4xl">{SYMBOL_SHEET.title}</h1>
    <p className="mt-2 text-stone-600">{SYMBOL_SHEET.subtitle}</p>
    <OperationsTable/>
    <p className="mt-6 text-sm text-stone-600">{SYMBOL_SHEET.footer}</p>
  </main>;
}
