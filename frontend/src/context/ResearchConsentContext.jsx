import {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {consentApi} from '../api/client.js';
import {useAuth} from './AuthContext.jsx';

const ResearchConsentContext = createContext(null);

// App keys this provider by student, so one account cannot inherit another's status,
// while renewing the same student's session keeps it (status is re-checked in place).
export function ResearchConsentProvider({children}) {
  const {session} = useAuth();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(session));
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const next = await consentApi.status();
      if (sequence.current === request) setStatus(next);
      return next;
    } catch (failure) {
      if (sequence.current === request) {
        setStatus(null);
        setError(failure.message);
      }
      return null;
    } finally {
      if (sequence.current === request) setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    refresh();
    const invalidate = () => { setStatus(null); refresh(); };
    window.addEventListener('research-consent-required', invalidate);
    return () => {
      sequence.current++;
      window.removeEventListener('research-consent-required', invalidate);
    };
  }, [refresh]);

  return <ResearchConsentContext.Provider value={{status, error, loading, refresh}}>{children}</ResearchConsentContext.Provider>;
}

export const useResearchConsent = () => useContext(ResearchConsentContext);

export function ConsentStatusMessage() {
  const {error, loading, refresh} = useResearchConsent();
  const {logout} = useAuth();
  return <main className="mx-auto max-w-xl px-6 py-16">
    {loading ? <p role="status">Checking participation requirements...</p> : <>
      <p role="alert" className="error">{error || 'Unable to check participation requirements.'}</p>
      <button className="primary" onClick={refresh}>Try again</button>
    </>}
    <button className="secondary-action" onClick={logout}>Sign out</button>
  </main>;
}
