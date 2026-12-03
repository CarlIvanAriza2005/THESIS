import {createContext,useContext,useMemo} from 'react';
import {practiceDraftStore} from '../api/practice-draft-store.js';
const Context=createContext(null);
// Practice drafts for the signed-in student. They survive route changes and a page refresh
// (sessionStorage, 2026-12-01), but never a sign-out (AuthContext.logout clears them), and they
// are keyed by student, so another student on the same tab starts empty.
export function AnswerDraftProvider({student,children}) {
  const value=useMemo(()=>({
    read:id=>practiceDraftStore.read(student,id),
    set:(id,name,answer)=>practiceDraftStore.set(student,id,name,answer),
    clear:id=>practiceDraftStore.clear(student,id),
  }),[student]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useAnswerDrafts=()=>useContext(Context);
