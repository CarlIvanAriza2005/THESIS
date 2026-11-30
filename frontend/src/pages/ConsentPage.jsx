import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import {ConsentStatusMessage, useResearchConsent} from '../context/ResearchConsentContext.jsx';
import {consentApi} from '../api/client.js';

const researchFields = [
  ['purpose', 'Why this study'], ['procedures', 'What you will do'],
  ['risksAndBenefits', 'Risks and benefits'], ['voluntaryParticipation', 'Your choice'],
  ['withdrawal', 'Stopping or withdrawing'], ['contact', 'Contact'],
];
const privacyFields = [
  ['dataCollected', 'What is collected'], ['dataUse', 'How it is used'],
  ['accessAndSharing', 'Who can see it'], ['retention', 'How long it is kept'],
  ['withdrawalAndDeletion', 'Deleting your data'], ['aiProcessing', 'AI explanations'], ['contact', 'Privacy contact'],
];
// What clicking "I agree" means. It covers both the research consent and the privacy information
// (the server records both as accepted), and the 18-or-older requirement.
export const AGREEMENT = 'By clicking I agree, you confirm that you are 18 years of age or older, that you have read the information above, and that you voluntarily agree to take part in this research and to the use of your information as described.';

function DocumentSection({document, fields}) {
  return <section className="mt-6 rounded-xl border border-stone-200 bg-white p-6">
    <h2 className="font-serif text-2xl">{document.title}</h2>
    {fields.map(([key, label]) => <div key={key} className="mt-5">
      <h3 className="font-semibold">{label}</h3>
      <p className="mt-2 whitespace-pre-wrap break-words leading-7">{document[key]}</p>
    </div>)}
  </section>;
}

// One button, "I agree" (author decision 2026-11-26): no checkboxes and no decline button. A student
// who does not want to take part tells the researchers and does not click it.
function AgreeForm({document, refresh}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function agree() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await consentApi.accept({researchConsent: true, privacyAcknowledged: true, version: document.version, documentHash: document.hash});
      const latest = await refresh();
      if (latest?.accepted) navigate('/app', {replace: true});
    } catch (failure) {
      if (failure.code === 'CONSENT_DOCUMENT_CHANGED') await refresh();
      setError(failure.message);
    } finally { setBusy(false); }
  }
  return <section className="mt-8 rounded-xl border-2 border-emerald-800 bg-emerald-50 p-6" data-testid="consent-agree">
    <h2 className="font-serif text-2xl">Do you agree to take part?</h2>
    <p className="mt-3 leading-7">{AGREEMENT}</p>
    {error && <p role="alert" className="error">{error}</p>}
    <button type="button" className="primary max-w-xs" disabled={busy} onClick={agree}>{busy ? 'Saving...' : 'I agree'}</button>
  </section>;
}

export default function ConsentPage() {
  const {status, error, loading, refresh} = useResearchConsent();
  const {logout} = useAuth();
  if (loading || error || !status) return <ConsentStatusMessage/>;
  return <main className="mx-auto max-w-3xl px-6 py-12">
    <p className="eyebrow">LOGIC LAB</p>
    <h1 className="mt-4 font-serif text-4xl">Research consent</h1>
    {!status.required ? <>
      <p role="status" className="notice mt-6">Research consent collection is not enabled. No acknowledgment has been recorded on this page.</p>
      <Link className="primary" to="/app">Return to workspace</Link>
    </> : <>
      <p className="mt-5 leading-7">Before you start, please read the information below about this study and how your information is used. Then tell us whether you agree to take part.</p>
      <p className="help">Document version: {status.document.version}</p>
      <DocumentSection document={status.document.content.researchConsent} fields={researchFields}/>
      <DocumentSection document={status.document.content.privacyAcknowledgment} fields={privacyFields}/>
      {status.accepted ? <>
        <p role="status" className="notice mt-6">You agreed on {new Date(status.acceptedAt).toLocaleString()}.</p>
        <Link className="primary" to="/app">Return to workspace</Link>
        <button className="secondary-action" onClick={logout}>Sign out</button>
      </> : <AgreeForm key={status.document.hash} document={status.document} refresh={refresh}/>}
    </>}
  </main>;
}
