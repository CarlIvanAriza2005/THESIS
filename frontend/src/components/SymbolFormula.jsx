import {useEffect,useMemo,useRef} from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {EXERCISE_SCREEN,OPERATION_ORDER,OPERATIONS,symbolTooltip} from '../content/learning-content.js';

const TEX_OF={negation:'\\neg',conjunction:'\\land',disjunction:'\\lor',implication:'\\rightarrow',biconditional:'\\leftrightarrow'};
const OPERATION_OF_SYMBOL=Object.fromEntries(OPERATION_ORDER.map(o=>[OPERATIONS[o].symbol,o]));
// Operations used in a formula, in course order, read from its TeX (no evaluation).
export const operationsIn=tex=>OPERATION_ORDER.filter(o=>new RegExp(TEX_OF[o].replace(/\\/g,'\\\\')+'(?![a-z])').test(tex));
// Highlight one part of the formula (the current step): its TeX is a substring of the whole.
export function highlightTex(tex,part){
  if(!part||part===tex||!tex.includes(part))return tex;
  return tex.replace(part,()=>`\\underline{\\textcolor{#b45309}{${part}}}`);
}

// A formula whose every symbol has a tooltip with its name ("∧ (and)"), with the names listed
// under it. Display only; KaTeX renders it, then each symbol gets a title.
export default function SymbolFormula({tex,highlight=null,legend=true,testId}){
  const ref=useRef(null);
  const html=useMemo(()=>katex.renderToString(highlightTex(tex,highlight),{throwOnError:false,trust:false}),[tex,highlight]);
  useEffect(()=>{
    for(const el of ref.current?.querySelectorAll('.katex-html *')??[]){
      const operation=el.children.length===0?OPERATION_OF_SYMBOL[el.textContent.trim()]:null;
      if(operation){el.setAttribute('title',symbolTooltip(operation));el.dataset.symbol=operation;}
    }
  },[html]);
  const used=operationsIn(tex);
  return <span className="symbol-formula" data-testid={testId}>
    <span ref={ref} dangerouslySetInnerHTML={{__html:html}}/>
    {legend&&used.length>0&&<span className="symbol-legend" data-testid="symbol-legend"><span>{EXERCISE_SCREEN.symbolsLabel}</span> {used.map(o=><span key={o} className="symbol-name" title={symbolTooltip(o)}>{symbolTooltip(o)}</span>)}</span>}
  </span>;
}

// Variable values as coloured chips: TRUE green, FALSE red.
// Then (practice only) the same values as a sentence ("p is true and q is false."), on its own
// line. The pre-test and post-test pass sentence={false}: chips only (author decision 2026-11-26).
export function ValueChips({assignment,sentence=true}){
  return <>
    <div className="my-5 flex flex-wrap justify-center gap-3" data-testid="value-chips">{Object.entries(assignment).map(([name,value])=>
      <span key={name} data-testid={`value-${name}`} className={`value-chip ${value?'is-true':'is-false'}`}>{name} = {EXERCISE_SCREEN.valueText(value)}</span>)}</div>
    {sentence&&<p className="value-sentence" data-testid="value-sentence">{EXERCISE_SCREEN.assignmentSentence(assignment)}</p>}
  </>;
}

// The formula read in English, from the server (display only; never with values substituted).
export function EnglishReading({english}){
  return english?<p className="english-reading" data-testid="english-reading">{english}</p>:null;
}
