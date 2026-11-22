import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {profileApi} from '../api/client.js';
import {useAuth} from '../context/AuthContext.jsx';
import PracticeShell from '../components/PracticeShell.jsx';

export default function ProfilePage(){
  const {logout}=useAuth();
  const [profile,setProfile]=useState(null),[error,setError]=useState(''),[saved,setSaved]=useState(''),[pwMessage,setPwMessage]=useState(''),[pwError,setPwError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;profileApi.get().then(p=>{if(active)setProfile(p);}).catch(()=>{if(active)setError('We could not load your profile.');});return()=>{active=false;};},[]);
  async function save(event){event.preventDefault();setSaved('');setError('');const form=new FormData(event.currentTarget);
    try{setProfile(await profileApi.update({fullName:form.get('fullName').trim(),schoolSection:form.get('schoolSection').trim()}));setSaved('Profile saved.');}catch(e){setError(e.message);}}
  async function changePassword(event){event.preventDefault();setPwMessage('');setPwError('');const formEl=event.currentTarget,form=new FormData(formEl);
    if(form.get('newPassword')!==form.get('confirmPassword')){setPwError('New passwords do not match.');return;}
    setBusy(true);try{await profileApi.changePassword({currentPassword:form.get('currentPassword'),newPassword:form.get('newPassword')});formEl.reset();setPwMessage('Password changed.');}catch(e){setPwError(e.message);}finally{setBusy(false);}}
  return <PracticeShell>
    <h1 className="font-serif text-4xl">Profile</h1>
    {!profile&&!error&&<p role="status" className="notice mt-8">Loading your profile...</p>}
    {error&&<p role="alert" className="error mt-6">{error}</p>}
    {profile&&<form onSubmit={save} className="mt-8 rounded-2xl border border-stone-200 bg-white p-6" data-testid="profile-form">
      <p className="text-sm text-stone-500">Email: <span className="font-medium text-stone-800">{profile.email}</span></p>
      <label htmlFor="fullName" className="mt-4 block text-sm font-semibold">Full name</label>
      <input id="fullName" name="fullName" defaultValue={profile.fullName??''} required maxLength={100} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <label htmlFor="schoolSection" className="mt-4 block text-sm font-semibold">School or section <span className="font-normal text-stone-500">(optional)</span></label>
      <input id="schoolSection" name="schoolSection" defaultValue={profile.schoolSection??''} maxLength={100} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <button type="submit" className="primary max-w-xs">Save profile</button>
      {saved&&<p role="status" className="notice mt-3">{saved}</p>}
    </form>}
    <form onSubmit={changePassword} className="mt-6 rounded-2xl border border-stone-200 bg-white p-6" data-testid="password-form">
      <h2 className="font-semibold">Change password</h2>
      <label htmlFor="currentPassword" className="mt-4 block text-sm">Current password</label>
      <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <label htmlFor="newPassword" className="mt-4 block text-sm">New password <span className="text-stone-500">(at least 12 characters)</span></label>
      <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={12} required className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <label htmlFor="confirmPassword" className="mt-4 block text-sm">Confirm new password</label>
      <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"/>
      <button type="submit" className="primary max-w-xs" disabled={busy}>{busy?'Saving...':'Change password'}</button>
      {pwMessage&&<p role="status" className="notice mt-3">{pwMessage}</p>}
      {pwError&&<p role="alert" className="error mt-3">{pwError}</p>}
    </form>
    <div className="mt-6 flex flex-wrap items-center gap-6 text-sm">
      <Link to="/progress" className="text-emerald-800 underline">Your progress and results</Link>
      <Link to="/consent" className="text-emerald-800 underline">Research and privacy</Link>
      <button onClick={logout} className="rounded-lg border border-stone-300 px-5 py-2 hover:bg-white">Sign out</button>
    </div>
  </PracticeShell>;
}
