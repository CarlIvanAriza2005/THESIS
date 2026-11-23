// Unsubmitted test answers kept in this browser so a refresh or signing back in does
// not lose them. Keyed by student and test session; nothing is sent to the server
// until the student submits, and scoring is unchanged. Cleared on successful
// submission and on sign-out. Storage failures (private mode, blocked storage) are
// ignored: the test still works, answers just are not kept.
const PREFIX = 'logic-lab-test-answers:';

// The student is the token's subject; the email is a fallback for tokens without one.
export function studentKey(session) {
  try {
    const claims = JSON.parse(atob(session.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof claims.sub === 'string' && claims.sub) return claims.sub.toLowerCase();
  } catch { /* fall through */ }
  return session?.email ? `email:${session.email.toLowerCase()}` : null;
}
const keyOf = (student, sessionId) => `${PREFIX}${student}:${sessionId}`;

// Only answers that fit this test: known step keys with 'true' or 'false'.
export function validAnswerKeys(exercises) {
  return new Set(exercises.flatMap((exercise, i) => [`${i}:final`, ...exercise.intermediateSteps.map(step => `${i}:${step.operationPath}`)]));
}

export const testAnswerStore = {
  read(student, sessionId, exercises) {
    if (!student || !sessionId) return {};
    try {
      const saved = JSON.parse(localStorage.getItem(keyOf(student, sessionId)) ?? 'null');
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
      const allowed = validAnswerKeys(exercises);
      return Object.fromEntries(Object.entries(saved).filter(([key, value]) => allowed.has(key) && (value === 'true' || value === 'false')));
    } catch { return {}; }
  },
  write(student, sessionId, answers) {
    if (!student || !sessionId) return;
    try {
      if (Object.keys(answers).length) localStorage.setItem(keyOf(student, sessionId), JSON.stringify(answers));
      else localStorage.removeItem(keyOf(student, sessionId));
    } catch { /* storage unavailable */ }
  },
  clear(student, sessionId) {
    if (!student || !sessionId) return;
    try { localStorage.removeItem(keyOf(student, sessionId)); } catch { /* storage unavailable */ }
  },
  clearStudent(student) {
    if (!student) return;
    try {
      const prefix = `${PREFIX}${student}:`;
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (key?.startsWith(prefix)) localStorage.removeItem(key);
      }
    } catch { /* storage unavailable */ }
  },
};
