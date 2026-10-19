import {createContext,useContext,useState} from 'react';
const Context=createContext(null);
// UI-only, in-memory drafts survive route unmounts, but never a sign-out or reload.
export function AnswerDraftProvider({children}) {
  const [drafts,setDrafts]=useState({});
  return <Context.Provider value={{read:id=>drafts[id]??{},save:(id,answers)=>setDrafts(previous=>({...previous,[id]:answers})),clear:id=>setDrafts(previous=>{const next={...previous};delete next[id];return next;})}}>{children}</Context.Provider>;
}
export const useAnswerDrafts=()=>useContext(Context);
