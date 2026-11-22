import {NavLink,Link} from 'react-router-dom';
import SessionTimer from './SessionTimer.jsx';
import SiteFooter from './SiteFooter.jsx';

// Student navigation: Home | Learn | Progress | Profile. Tests are reached from
// Home and Progress; sign out is on Profile.
const nav=({isActive})=>isActive?'font-semibold text-emerald-900 underline underline-offset-4':'';
export default function PracticeShell({children}) {return <div className="flex min-h-screen flex-col bg-[#f7f8f3]"><header className="practice-header"><div className="practice-nav"><Link to="/app" className="brand"><span className="brand-mark" aria-hidden="true">∴</span> Logic Lab</Link><nav aria-label="Main" className="flex items-center gap-6 text-sm"><NavLink to="/app" end className={nav}>Home</NavLink><NavLink to="/exercises" className={nav}>Learn</NavLink><NavLink to="/progress" className={nav}>Progress</NavLink><NavLink to="/profile" className={nav}>Profile</NavLink></nav></div><SessionTimer/></header><main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">{children}</main><SiteFooter signedIn/></div>;}
