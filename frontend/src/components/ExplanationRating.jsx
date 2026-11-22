import {useState} from 'react';
import {assessmentApi} from '../api/client.js';

// "Was this explanation helpful?" for an explanation already delivered for the
// student's attempt. Stored with the explanation's audit record; changes nothing else.
export default function ExplanationRating({attemptId,initial=null}){
  const [rating,setRating]=useState(initial),[failed,setFailed]=useState(false);
  async function rate(value){setFailed(false);try{const saved=await assessmentApi.rateExplanation(attemptId,value);setRating(saved.rating);}catch{setFailed(true);}}
  const button=(value,label)=><button type="button" aria-pressed={rating===value} onClick={()=>rate(value)}
    className={`rounded-lg border px-3 py-1 text-xs ${rating===value?'border-emerald-700 bg-emerald-50 font-semibold text-emerald-900':'border-stone-300 text-stone-600'}`}>{label}</button>;
  return <div data-testid="explanation-rating" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-500">
    <span>Was this explanation helpful?</span>{button('helpful','Helpful')}{button('not-helpful','Not helpful')}
    {rating&&!failed&&<span role="status">Thanks for the feedback.</span>}
    {failed&&<span role="status">Your rating could not be saved.</span>}
  </div>;
}
