import {Link} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import SessionTimer from './SessionTimer.jsx';
export default function PracticeShell({children}) {const {logout}=useAuth();return <div className="min-h-screen bg-[#f7f8f3]"><header className="practice-header"><div className="practice-nav"><Link to="/app" className="brand"><span className="brand-mark" aria-hidden="true">∴</span> Logic Lab</Link><nav className="flex items-center gap-6 text-sm"><Link to="/exercises">Exercises</Link><Link to="/progress">Progress</Link><Link to="/tests">Tests</Link><button onClick={logout}>Sign out</button></nav></div><SessionTimer/></header><main className="mx-auto max-w-4xl px-6 py-10">{children}</main></div>;}
