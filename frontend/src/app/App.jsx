import CTAPage from '../pages/CTAPage.jsx';
import TestPage from '../pages/TestPage.jsx';
import {AnswerDraftProvider} from '../context/AnswerDraftContext.jsx';
import ProgressPage from '../pages/ProgressPage.jsx';
import StudyPlanPage from '../pages/StudyPlanPage.jsx';
import ExercisePage from '../pages/ExercisePage.jsx';
import ExercisesPage from '../pages/ExercisesPage.jsx';
import {Routes,Route,Navigate} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import {studentKey} from '../api/client.js';
import AuthPage from '../pages/AuthPage.jsx';
import HomePage from '../pages/HomePage.jsx';
import LandingPage from '../pages/LandingPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import ConsentPage from '../pages/ConsentPage.jsx';
import GuidePage from '../pages/GuidePage.jsx';
import SymbolSheetPage from '../pages/SymbolSheetPage.jsx';
import DemoPage from '../pages/DemoPage.jsx';
import AdminApp,{AdminForbidden} from '../pages/AdminPages.jsx';
import {ConsentStatusMessage, ResearchConsentProvider, useResearchConsent} from '../context/ResearchConsentContext.jsx';

function Protected({children, requireConsent = true}) {
  const {session} = useAuth();
  const {status} = useResearchConsent();
  if (!session) return <Navigate to="/login" replace/>;
  if (requireConsent) {
    // A known status keeps the page mounted while it is re-checked (for example after a
    // session renewal), so unsaved answers and page state survive. No status yet, or a
    // failed check (which clears it), still shows the status message.
    if (!status) return <ConsentStatusMessage/>;
    if (status.required && !status.accepted) return <Navigate to="/consent" replace/>;
  }
  return children;
}

export default function App() {
  const {session, role} = useAuth();
  // Keyed by student, not token: renewing a session keeps consent status and practice
  // drafts, while a different student (or signing out) still gets fresh providers.
  const student = studentKey(session) ?? 'signed-out';
  // Wait for the role before showing anything signed-in: admins see only the admin dashboard
  // (read-only), never the student flow.
  if (session && !role) return <main className="p-10" role="status">Loading…</main>;
  if (session && role === 'admin') return <Routes>
    <Route path="/admin/*" element={<AdminApp/>}/>
    <Route path="*" element={<Navigate to="/admin" replace/>}/>
  </Routes>;
  return <ResearchConsentProvider key={student}>
    <AnswerDraftProvider key={student} student={student}>
      <Routes>
        <Route path="/consent" element={<Protected requireConsent={false}><ConsentPage/></Protected>}/>
        <Route path="/cta/:posttestId" element={<Protected><CTAPage/></Protected>}/>
        <Route path="/tests" element={<Protected><TestPage/></Protected>}/>
        <Route path="/tests/sessions/:sessionId" element={<Protected><TestPage/></Protected>}/>
        <Route path="/tests/sessions/:sessionId/results" element={<Protected><TestPage results/></Protected>}/>
        <Route path="/" element={<LandingPage/>}/>
        <Route path="/symbols" element={<SymbolSheetPage/>}/>
        <Route path="/guide" element={<Protected><GuidePage/></Protected>}/>
        <Route path="/practice/demo" element={<Protected><DemoPage/></Protected>}/>
        <Route path="/login" element={<AuthPage/>}/>
        <Route path="/register" element={<AuthPage register/>}/>
        <Route path="/app" element={<Protected><HomePage/></Protected>}/>
        <Route path="/profile" element={<Protected><ProfilePage/></Protected>}/>
        <Route path="/exercises" element={<Protected><ExercisesPage/></Protected>}/>
        <Route path="/exercises/:exerciseId" element={<Protected><ExercisePage/></Protected>}/>
        <Route path="/progress" element={<Protected><ProgressPage/></Protected>}/>
        <Route path="/study-plan" element={<Protected><StudyPlanPage/></Protected>}/>
        <Route path="/admin/*" element={session ? <AdminForbidden/> : <Navigate to="/login" replace/>}/>
        <Route path="*" element={<Navigate to="/app" replace/>}/>
      </Routes>
    </AnswerDraftProvider>
  </ResearchConsentProvider>;
}
