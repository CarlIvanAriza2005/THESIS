import {createContext,useContext,useEffect,useState} from 'react';
import {authApi,sessionApi,sessionStore,quickStore,tokenExpiry,expireSession} from '../api/client.js';
import {studentKey,testAnswerStore} from '../api/test-answer-store.js';
import {practiceDraftStore} from '../api/practice-draft-store.js';
import {QUICK_SIGN_IN} from '../content/learning-content.js';
const AuthContext=createContext(null);
export function AuthProvider({children}) {
  const [session,setSession]=useState(() => {const saved=sessionStore.read(); if(saved?.token && tokenExpiry(saved.token)>Date.now()) return saved; return null;});
  const [expired,setExpired]=useState(() => { const token=sessionStore.read()?.token; return Boolean(token && tokenExpiry(token)<=Date.now()); });
  // The account's role decides between the admin dashboard and the student flow. Fetched once per
  // signed-in account (not per token, so renewing a session keeps the page); if the check fails,
  // the student flow is shown and the server still refuses anything the account may not do.
  const [role,setRole]=useState(null);
  const account=studentKey(session);
  useEffect(() => {
    if(!account){setRole(null);return undefined;}
    let live=true;setRole(null);
    sessionApi.role().then(r=>{if(live)setRole(r?.role==='admin'?'admin':'student');}).catch(()=>{if(live)setRole('student');});
    return()=>{live=false;};
  },[account]);
  useEffect(() => {const onExpiry=()=>{setSession(null);setExpired(true);};window.addEventListener('session-expired',onExpiry);return()=>window.removeEventListener('session-expired',onExpiry);},[]);
  useEffect(() => {
    if(!session){sessionStore.clear();return;}
    const check=()=>{if(tokenExpiry(session.token)<=Date.now())expireSession();};
    // Tokens without an expiry (all new ones) never time out, so no timer is set for them.
    const expiry=tokenExpiry(session.token),timer=Number.isFinite(expiry)?setTimeout(check,Math.max(0,expiry-Date.now())):null;
    window.addEventListener('focus',check);
    return()=>{clearTimeout(timer);window.removeEventListener('focus',check);};
  },[session]);
  async function login(email,password) {const data=await authApi.login({email,password});const next={token:data.accessToken,email};if(tokenExpiry(next.token)<=Date.now())throw new Error('The server returned an invalid session.');sessionStore.write(next);setSession(next);setExpired(false);}
  async function quickLogin() {let next=quickStore.read();
    if(!next?.token){const data=await authApi.quick();next={token:data.accessToken,number:data.participantCode};quickStore.write(next);}
    sessionStore.write(next);setSession(next);setExpired(false);}
  // Signing out deliberately discards this student's unsubmitted test answers; an expired
  // session does not (expireSession), so they are restored after signing back in.
  function logout(){if(session?.number){if(!window.confirm(QUICK_SIGN_IN.signOutWarning(session.number)))return;quickStore.clear();}const who=studentKey(session);testAnswerStore.clearStudent(who);practiceDraftStore.clearStudent(who);sessionStore.clear();setSession(null);setExpired(false);}
  // After a password change the server revokes the old token and returns a new one for this device.
  function renew(token){if(!session||!token)return;const next={...session,token};sessionStore.write(next);setSession(next);}
  return <AuthContext.Provider value={{session,expired,login,quickLogin,logout,renew,role}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);