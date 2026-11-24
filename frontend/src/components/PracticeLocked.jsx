import {Link} from 'react-router-dom';
import {PRACTICE_LOCKED} from '../content/learning-content.js';

// Shown wherever practice is requested before the pre-test is submitted. The server
// enforces the lock (409 PRETEST_REQUIRED); this only explains it.
export const isPracticeLocked = error => error?.code === 'PRETEST_REQUIRED';
export default function PracticeLocked({action = true}) {
  return <section className="notice mt-6" role="status" data-testid="practice-locked">
    <p className="font-semibold">{PRACTICE_LOCKED.title}</p>
    <p className="mt-2">{PRACTICE_LOCKED.body}</p>
    {action && <Link className="primary max-w-xs" to="/tests">{PRACTICE_LOCKED.action}</Link>}
  </section>;
}
