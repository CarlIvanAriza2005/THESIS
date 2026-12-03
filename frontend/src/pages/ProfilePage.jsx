import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {profileApi} from '../api/client.js';
import {useAuth} from '../context/AuthContext.jsx';
import PracticeShell from '../components/PracticeShell.jsx';
import {reduceMotion,setReduceMotion} from '../motion.js';

// A password input with a Show/Hide button (2026-11-30). The button's name comes from its text,
// not a label, so the field keeps its own label alone.
function PasswordField({id,name,label,hint,autoComplete,minLength,value,onChange}){
  const [shown,setShown]=useState(false);
  return <>
    <label htmlFor={id} className="mt-4 block text-sm">{label}{hint&&<span className="text-stone-500"> {hint}</span>}</label>
    <div className="mt-1 flex gap-2">
      <input id={id} name={name} type={shown?'text':'password'} autoComplete={autoComplete} minLength={minLength} required value={value} onChange={onChange} className="w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <button type="button" aria-controls={id} aria-pressed={shown} onClick={()=>setShown(s=>!s)} className="shrink-0 rounded-lg border border-stone-300 px-3 text-sm hover:bg-stone-100">
        {shown?'Hide':'Show'}<span className="sr-only"> {label.toLowerCase()}</span>
      </button>
    </div>
  </>;
}

export default function ProfilePage(){
  const {logout,renew,session}=useAuth();
  const numbered=Boolean(session?.number);   // quick sign-in: no email or password to manage
  const [profile,setProfile]=useState(null),[error,setError]=useState(''),[saved,setSaved]=useState(''),[pwMessage,setPwMessage]=useState(''),[pwError,setPwError]=useState(''),[busy,setBusy]=useState(false);
  const [pw,setPw]=useState({currentPassword:'',newPassword:'',confirmPassword:''});
  const [calm,setCalm]=useState(reduceMotion);
  const [confirming,setConfirming]=useState(false),[revokeError,setRevokeError]=useState(''),[revoking,setRevoking]=useState(false);
  const field=key=>({value:pw[key],onChange:e=>setPw(p=>({...p,[key]:e.target.value}))});
  useEffect(()=>{let active=true;profileApi.get().then(p=>{if(active)setProfile(p);}).catch(()=>{if(active)setError('We could not load your profile.');});return()=>{active=false;};},[]);
  async function save(event){event.preventDefault();setSaved('');setError('');const form=new FormData(event.currentTarget);
    try{setProfile(await profileApi.update({fullName:form.get('fullName').trim()}));setSaved('Profile saved.');}catch(e){setError(e.message);}}
  async function changePassword(event){event.preventDefault();setPwMessage('');setPwError('');
    if(pw.newPassword!==pw.confirmPassword){setPwError('New passwords do not match.');return;}
    setBusy(true);
    try{const result=await profileApi.changePassword({currentPassword:pw.currentPassword,newPassword:pw.newPassword});
      if(result?.accessToken)renew(result.accessToken);   // this device stays signed in; others are signed out
      setPw({currentPassword:'',newPassword:'',confirmPassword:''});setPwMessage('Password changed. Any other device signed in to your account has been signed out.');}
    catch(e){setPwError(e.message);}finally{setBusy(false);}}
  async function signOutEverywhere(){setRevokeError('');setRevoking(true);
    try{await profileApi.signOutEverywhere();logout();}catch(e){setRevokeError(e.message);setRevoking(false);}}
  const match=pw.confirmPassword?pw.newPassword===pw.confirmPassword:null;
  return <PracticeShell>
    <h1 className="font-serif text-4xl">Profile</h1>
    {!profile&&!error&&<p role="status" className="notice mt-8">Loading your profile...</p>}
    {error&&<p role="alert" className="error mt-6">{error}</p>}
    {profile&&<form onSubmit={save} className="mt-8 rounded-2xl border border-stone-200 bg-white p-6" data-testid="profile-form">
      <p className="text-sm text-stone-500">{numbered?'Student number':'Email'}: <span className="font-medium text-stone-800">{numbered?session.number:profile.email}</span></p>
      <label htmlFor="fullName" className="mt-4 block text-sm font-semibold">Full name</label>
      <input id="fullName" name="fullName" defaultValue={profile.fullName??''} required maxLength={100} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <button type="submit" className="primary max-w-xs">Save profile</button>
      {saved&&<p role="status" className="notice mt-3">{saved}</p>}
    </form>}
    {!numbered&&<><form onSubmit={changePassword} className="mt-6 rounded-2xl border border-stone-200 bg-white p-6" data-testid="password-form">
      <h2 className="font-semibold">Change password</h2>
      <p className="mt-1 text-sm text-stone-500">Your new password needs at least 12 characters. Changing it signs out every other device signed in to your account.</p>
      <PasswordField id="currentPassword" name="currentPassword" label="Current password" autoComplete="current-password" {...field('currentPassword')}/>
      <PasswordField id="newPassword" name="newPassword" label="New password" hint="(at least 12 characters)" autoComplete="new-password" minLength={12} {...field('newPassword')}/>
      <PasswordField id="confirmPassword" name="confirmPassword" label="Confirm new password" autoComplete="new-password" {...field('confirmPassword')}/>
      {match!==null&&<p aria-live="polite" data-testid="password-match" className={`mt-2 text-sm ${match?'text-emerald-800':'text-amber-800'}`}>{match?'Passwords match.':'Passwords do not match yet.'}</p>}
      <button type="submit" className="primary max-w-xs" disabled={busy}>{busy?'Saving...':'Change password'}</button>
      {pwMessage&&<p role="status" className="notice mt-3">{pwMessage}</p>}
      {pwError&&<p role="alert" className="error mt-3">{pwError}</p>}
    </form>
    <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-6" data-testid="sessions">
      <h2 className="font-semibold">Signed-in devices</h2>
      <p className="mt-1 text-sm text-stone-500">If you signed in on a shared or lost device, sign out everywhere. This device is signed out too, and you sign in again with your password.</p>
      {!confirming
        ?<button type="button" className="secondary-action mt-4" onClick={()=>setConfirming(true)}>Sign out of all devices</button>
        :<div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-sm">Sign out of every device, including this one?</span>
          <button type="button" className="primary max-w-xs" disabled={revoking} onClick={signOutEverywhere}>{revoking?'Signing out...':'Yes, sign out everywhere'}</button>
          <button type="button" className="secondary-action" disabled={revoking} onClick={()=>setConfirming(false)}>Cancel</button>
        </div>}
      {revokeError&&<p role="alert" className="error mt-3">{revokeError}</p>}
    </section></>}
    <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-6" data-testid="display-settings">
      <h2 className="font-semibold">Display</h2>
      <label className="consent-choice mt-3 text-sm">
        <input type="checkbox" checked={calm} onChange={e=>{setCalm(e.target.checked);setReduceMotion(e.target.checked);}}/>
        <span>Reduce motion: no pop-in animation when a new question or result appears. Saved on this device.</span>
      </label>
    </section>
    <div className="mt-6 flex flex-wrap items-center gap-6 text-sm">
      <Link to="/progress" className="text-emerald-800 underline">Your progress and results</Link>
      <Link to="/consent" className="text-emerald-800 underline">Research and privacy</Link>
    </div>
  </PracticeShell>;
}
