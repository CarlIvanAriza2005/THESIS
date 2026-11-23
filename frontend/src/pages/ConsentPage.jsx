import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import {ConsentStatusMessage, useResearchConsent} from '../context/ResearchConsentContext.jsx';
import {consentApi} from '../api/client.js';

const researchFields = [
  ['purpose', 'Purpose'], ['procedures', 'What participation involves'],
  ['risksAndBenefits', 'Risks and benefits'], ['voluntaryParticipation', 'Voluntary participation'],
  ['withdrawal', 'Withdrawing from the study'], ['contact', 'Research contact'],
];
const privacyFields = [
  ['dataCollected', 'Information collected'], ['dataUse', 'How information is used'],
  ['accessAndSharing', 'Access and sharing'], ['retention', 'Retention'],
  ['withdrawalAndDeletion', 'Withdrawal and deletion'], ['aiProcessing', 'AI processing'], ['contact', 'Privacy contact'],
];

function DocumentSection({document, fields}) {
  return <section className="mt-8 rounded-xl border border-stone-200 bg-white p-6">
    <h2 className="font-serif text-2xl">{document.title}</h2>
    {fields.map(([key, label]) => <div key={key} className="mt-5">
      <h3 className="font-semibold">{label}</h3>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7">{document[key]}</p>
    </div>)}
  </section>;
}

function AcknowledgmentForm({document, refresh}) {
  const navigate = useNavigate();
  const {logout} = useAuth();
  const [researchConsent, setResearchConsent] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (!researchConsent || !privacyAcknowledged || busy) return;
    setBusy(true);
    setError('');
    try {
      await consentApi.accept({researchConsent, privacyAcknowledged, version: document.version, documentHash: document.hash});
      const latest = await refresh();
      if (latest?.accepted) navigate('/app', {replace: true});
    } catch (failure) {
      if (failure.code === 'CONSENT_DOCUMENT_CHANGED') {
        setResearchConsent(false);
        setPrivacyAcknowledged(false);
        await refresh();
      }
      setError(failure.message);
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-8">
    <label className="consent-choice"><input type="checkbox" required checked={researchConsent} disabled={busy} onChange={event => setResearchConsent(event.target.checked)}/><span>I am 18 years of age or older and voluntarily consent to participate in this research.</span></label>
    <label className="consent-choice"><input type="checkbox" required checked={privacyAcknowledged} disabled={busy} onChange={event => setPrivacyAcknowledged(event.target.checked)}/><span>I acknowledge that I have read the privacy information.</span></label>
    {error && <p role="alert" className="error">{error}</p>}
    <button type="submit" className="primary" disabled={busy || !researchConsent || !privacyAcknowledged}>{busy ? 'Saving...' : 'Agree and continue'}</button>
    <button type="button" className="secondary-action" disabled={busy} onClick={logout}>Decline and sign out</button>
  </form>;
}

export default function ConsentPage() {
  const {status, error, loading, refresh} = useResearchConsent();
  const {logout} = useAuth();
  if (loading || error || !status) return <ConsentStatusMessage/>;
  return <main className="mx-auto max-w-3xl px-6 py-12">
    <p className="eyebrow">LOGIC LAB</p>
    <h1 className="mt-4 font-serif text-4xl">Research participation</h1>
    {!status.required ? <>
      <p role="status" className="notice mt-6">Research consent collection is not enabled. No acknowledgment has been recorded on this page.</p>
      <Link className="primary" to="/app">Return to workspace</Link>
    </> : <>
      <p className="mt-5 leading-7">Read the research and privacy information before deciding whether to participate.</p>
      <p className="help">Document version: {status.document.version}</p>
      <DocumentSection document={status.document.content.researchConsent} fields={researchFields}/>
      <DocumentSection document={status.document.content.privacyAcknowledgment} fields={privacyFields}/>
      {status.accepted ? <>
        <p role="status" className="notice mt-6">Your acknowledgment was recorded on {new Date(status.acceptedAt).toLocaleString()}.</p>
        <Link className="primary" to="/app">Return to workspace</Link>
        <button className="secondary-action" onClick={logout}>Sign out</button>
      </> : <AcknowledgmentForm key={status.document.hash} document={status.document} refresh={refresh}/>}
    </>}
  </main>;
}
