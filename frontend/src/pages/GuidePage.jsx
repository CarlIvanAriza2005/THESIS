import {Link,useNavigate} from 'react-router-dom';
import PracticeShell from '../components/PracticeShell.jsx';
import GuideContent from '../components/GuideContent.jsx';
import {GUIDE_PAGE} from '../content/learning-content.js';

// The "Before you start" guide, reachable any time (Learn page, dashboard card). The same
// guide is shown on the Tests page before starting either test. No truth rules.
export default function GuidePage(){
  const navigate=useNavigate();
  return <PracticeShell>
    <p className="eyebrow text-emerald-800">{GUIDE_PAGE.eyebrow}</p>
    <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 sm:p-9"><GuideContent/></div>
    <div className="mt-6 flex flex-wrap items-center gap-4">
      <button type="button" className="primary max-w-xs" onClick={()=>window.history.length>1?navigate(-1):navigate('/app')}>{GUIDE_PAGE.confirm}</button>
      <Link className="text-sm text-emerald-800 underline" to="/symbols">{GUIDE_PAGE.symbolSheetLink}</Link>
    </div>
  </PracticeShell>;
}
