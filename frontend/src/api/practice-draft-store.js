// Unsubmitted practice answers, kept in this browser tab (sessionStorage) so a refresh does not
// lose them (2026-12-01; before, they were in memory only). Keyed by student and exercise, so
// another student signing in on the same tab never sees them. Cleared when the answer is checked
// and on sign-out. Nothing is sent to the server until "Check answer". Storage failures
// (private mode, blocked storage) are ignored: practice still works, answers just are not kept.
const PREFIX = 'logic-lab-practice-drafts:';
const keyOf = (student, exerciseId) => `${PREFIX}${student}:${exerciseId}`;

export const practiceDraftStore = {
  read(student, exerciseId) {
    if (!student || !exerciseId) return {};
    try {
      const saved = JSON.parse(sessionStorage.getItem(keyOf(student, exerciseId)) ?? 'null');
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
      return Object.fromEntries(Object.entries(saved).filter(([, value]) => value === 'true' || value === 'false'));
    } catch { return {}; }
  },
  // Records one step's answer; the rest of this exercise's draft is kept.
  set(student, exerciseId, name, value) {
    if (!student || !exerciseId) return;
    try { sessionStorage.setItem(keyOf(student, exerciseId), JSON.stringify({ ...this.read(student, exerciseId), [name]: value })); }
    catch { /* storage unavailable */ }
  },
  clear(student, exerciseId) {
    if (!student || !exerciseId) return;
    try { sessionStorage.removeItem(keyOf(student, exerciseId)); } catch { /* storage unavailable */ }
  },
  clearStudent(student) {
    if (!student) return;
    try {
      const prefix = `${PREFIX}${student}:`;
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
      }
    } catch { /* storage unavailable */ }
  },
};
