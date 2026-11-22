import {Link} from 'react-router-dom';
import {SITE} from '../config/site.js';

// Shared footer. Optional institutional details render only when configured.
export default function SiteFooter({signedIn=false}){
  const credits=[SITE.institution,SITE.department].filter(Boolean).join(' · ');
  return <footer data-testid="site-footer" className="border-t border-stone-200 bg-white px-6 py-8 text-sm text-stone-600">
    <div className="mx-auto flex max-w-4xl flex-col gap-3">
      <p><span className="font-semibold text-stone-800">{SITE.name}</span>: {SITE.description}</p>
      <nav className="flex flex-wrap gap-4" aria-label="Footer">
        <Link to={signedIn?'/app':'/'}>Home</Link>
        {signedIn&&<Link to="/exercises">Learn</Link>}
        {signedIn&&<Link to="/consent">Research and privacy</Link>}
      </nav>
      {credits&&<p>{credits}</p>}
      {SITE.researchers.length>0&&<p>Researchers: {SITE.researchers.join(', ')}</p>}
      {SITE.adviser&&<p>Adviser: {SITE.adviser}</p>}
      {SITE.contactEmail&&<p>Contact: {SITE.contactEmail}</p>}
      <p className="text-xs text-stone-500">© {SITE.year} {SITE.name}</p>
    </div>
  </footer>;
}
