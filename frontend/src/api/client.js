const KEY = 'logic-lab-session';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
export const sessionStore = {
  read() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
  write(value) { sessionStorage.setItem(KEY, JSON.stringify(value)); },
  clear() { sessionStorage.removeItem(KEY); },
};
export function tokenExpiry(token) {
  try { const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return Number.isFinite(claims.exp) ? claims.exp * 1000 : Infinity; } catch { return 0; }
}
// Stable identity of the signed-in student: the token's subject, with the email as a
// fallback for tokens without one. Unlike the token, it survives session renewal.
export function studentKey(session) {
  try {
    const claims = JSON.parse(atob(session.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof claims.sub === 'string' && claims.sub) return claims.sub.toLowerCase();
  } catch { /* fall through */ }
  return session?.email ? `email:${session.email.toLowerCase()}` : null;
}
// Quick sign-in (QUICK_SIGN_IN=on) has no password, so this browser remembers the account until the
// student signs out: closing the tab and pressing Sign in again returns to the same number.
const QUICK_KEY = 'logic-lab-quick-session';
export const quickStore = {
  read() { try { return JSON.parse(localStorage.getItem(QUICK_KEY)); } catch { return null; } },
  write(value) { try { localStorage.setItem(QUICK_KEY, JSON.stringify(value)); } catch { /* storage unavailable */ } },
  clear() { try { localStorage.removeItem(QUICK_KEY); } catch { /* storage unavailable */ } },
};
export function expireSession() { if (quickStore.read()?.token === sessionStore.read()?.token) quickStore.clear(); sessionStore.clear(); window.dispatchEvent(new Event('session-expired')); }
export async function apiRequest(path, {body, method = body ? 'POST' : 'GET', authenticated = true, timeoutMs = 15000} = {}) {
  const session = sessionStore.read();
  if (authenticated && (!session?.token || tokenExpiry(session.token) <= Date.now())) { expireSession(); throw new Error('Your session has expired. Please sign in again.'); }
  let response;
  try { response = await fetch(`${API_BASE_URL}${path}`, {method, headers:{'Content-Type':'application/json', ...(authenticated ? {Authorization:`Bearer ${session.token}`} : {})}, ...(body ? {body:JSON.stringify(body)} : {}), signal:AbortSignal.timeout(timeoutMs)}); }
  catch { throw new Error('Unable to reach the server. Please try again.'); }
  const data = await response.json().catch(() => null);
  if (response.status === 401 && authenticated) {
    if (sessionStore.read()?.token === session.token) expireSession();
    throw new Error('Your session has expired. Please sign in again.');
  }
  if (!response.ok) {
    const error = new Error(response.status >= 500 ? 'The server could not complete your request. Please try again.' : data?.error?.message || 'Request failed. Please try again.');
    error.code = data?.error?.code;
    error.status = response.status;
    if (authenticated && error.code === 'RESEARCH_CONSENT_REQUIRED' && sessionStore.read()?.token === session.token) {
      window.dispatchEvent(new Event('research-consent-required'));
    }
    throw error;
  }
  return data;
}
export const authApi = {
  // Concurrent lab sign-ins run bcrypt in the single backend process. Allow
  // the burst to finish instead of inviting duplicate submissions after 15s.
  register: body => apiRequest('/auth/register', {body,authenticated:false,timeoutMs:60000}),
  // Whether student sign-up is open (STUDENT_SELF_REGISTRATION); public.
  registration: () => apiRequest('/auth/registration', {authenticated:false,timeoutMs:90000})   /* a sleeping free server can take a minute */,
  quick: () => apiRequest('/auth/quick', {method:'POST',authenticated:false,timeoutMs:60000}),
  login: body => apiRequest('/auth/login', {body,authenticated:false,timeoutMs:60000}),
};
// The signed-in account's role ('admin' or 'student'), and the read-only admin dashboard.
export const sessionApi = { role: () => apiRequest('/session') };
export const adminApi = {
  participants: () => apiRequest('/admin/participants'),
  misconceptions: () => apiRequest('/admin/misconceptions'),
  mastery: () => apiRequest('/admin/mastery'),
  cta: () => apiRequest('/admin/cta'),
  summary: () => apiRequest('/admin/summary'),
  student: code => apiRequest(`/admin/students/${encodeURIComponent(code)}`),
};
export const profileApi = {
  get: () => apiRequest('/profile'),
  update: body => apiRequest('/profile', {method:'PUT', body}),
  // Returns a new accessToken: the change signs out every earlier session, this one included.
  changePassword: body => apiRequest('/profile/password', {body}),
  // "Sign out of all devices": every session of this account ends, this one too.
  signOutEverywhere: () => apiRequest('/session/revoke', {method:'POST'}),
};
export const consentApi = {
  status: () => apiRequest('/research/consent'),
  accept: body => apiRequest('/research/consent', {body}),
};
export const assessmentApi = {
  progress: () => apiRequest('/progress'),
  exercises: () => apiRequest('/exercises'),
  exercise: id => apiRequest(`/exercises/${encodeURIComponent(id)}`),
  explanation: id => apiRequest(`/attempts/${encodeURIComponent(id)}/explanation`, {method:'POST'}),
  submit: (id,response) => apiRequest(`/exercises/${encodeURIComponent(id)}/attempts`, {body:{response}}),
  diagnostics: id => apiRequest(`/attempts/${encodeURIComponent(id)}/diagnostics`),
  aboutFormula: id => apiRequest(`/attempts/${encodeURIComponent(id)}/about-formula`),
  practiceRecommendations: id => apiRequest(`/attempts/${encodeURIComponent(id)}/practice-recommendations`),
  studyPlan: () => apiRequest('/study-plan'),
  dashboard: () => apiRequest('/dashboard'),
  pretestFocus: () => apiRequest('/tests/focus'),
  lessons: () => apiRequest('/exercises/lessons'),
  demo: () => apiRequest('/exercises/demo'),
  focusPractice: (operation, mistake) => apiRequest(`/exercises/focus?operation=${encodeURIComponent(operation)}&mistake=${encodeURIComponent(mistake)}`),
  history: () => apiRequest('/progress/history'),
  rateExplanation: (id,rating) => apiRequest(`/attempts/${encodeURIComponent(id)}/explanation/rating`, {body:{rating}}),
};
