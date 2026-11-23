import {useEffect,useRef,useState} from 'react';
import {useAuth} from '../context/AuthContext.jsx';
import {tokenExpiry} from '../api/client.js';
export default function SessionTimer(){
  const {session,login}=useAuth();
  const [now,setNow]=useState(Date.now()),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const dialog=useRef(null),form=useRef(null);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const remaining=Math.max(0,Math.ceil((tokenExpiry(session?.token)-now)/1000));
  const warning=remaining<120;
  // Follows the token's own exp claim, so it tracks the server's ACCESS_TOKEN_MINUTES; h:mm:ss past an hour.
  const pad=n=>String(n).padStart(2,'0');
  const shown=remaining>=3600?`${Math.floor(remaining/3600)}:${pad(Math.floor(remaining%3600/60))}:${pad(remaining%60)}`:`${Math.floor(remaining/60)}:${pad(remaining%60)}`;
  async function renew(event){event.preventDefault();setBusy(true);setError('');try{await login(session.email,new FormData(event.currentTarget).get('password'));setNow(Date.now());form.current.reset();dialog.current.close();}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <><div className={`session-timer ${warning?'session-warning':''}`}>
    <span aria-hidden="true">◷</span><div><span className="session-caption">{warning?'Session ending soon':'Session time remaining'}</span><time role="timer" aria-label="Session time remaining">{shown}</time></div>
    <span className="sr-only" role="status">{warning?'Less than two minutes remain. Renew your session to continue.':''}</span>
    <button type="button" onClick={()=>{setError('');dialog.current.showModal();}}>Renew session</button>
  </div><dialog ref={dialog} className="ux-dialog" aria-labelledby="renew-title" onClose={()=>{form.current?.reset();setError('');}}>
    <h2 id="renew-title" className="font-serif text-3xl">Keep your practice going</h2><p className="mt-3 text-sm leading-6 text-stone-600">Confirm your password to renew your session. Your selected answers stay here.</p>
    <form ref={form} onSubmit={renew}><label htmlFor="renew-password">Password</label><input id="renew-password" name="password" type="password" autoComplete="current-password" required autoFocus/>{error&&<p className="error" role="alert">{error}</p>}<button type="submit" className="primary" disabled={busy}>{busy?'Signing in…':'Renew session'}</button></form>
    <button className="mt-4 text-sm underline" type="button" onClick={()=>dialog.current.close()}>Cancel</button>
  </dialog></>;
}
