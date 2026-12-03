// QUICK_SIGN_IN: off (default) or on. on = supervised session (author decision 2026-12-03): the Sign in
// button creates a numbered account (participant code 1, 2, 3, ...) without an email or password.
// Anyone with the link can then enter, so switch it off after the session. At most
// 60 new accounts per network per 15 minutes, on any date; the consent page still comes first when consent is required.
export function loadQuickSignIn(env = process.env) {
  const value = env.QUICK_SIGN_IN?.trim() || 'off';
  if (!['on', 'off'].includes(value)) throw new Error('QUICK_SIGN_IN must be on or off.');
  return value === 'on';
}
