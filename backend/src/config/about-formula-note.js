// Participant-facing "About this formula" note. The annotations are unreviewed
// engineering drafts, so the note is off unless ABOUT_FORMULA_NOTE=on. Any
// other value fails startup. Roll back by setting off (or removing it) and restarting.
export function loadAboutFormulaNote(env = process.env) {
  const value = env.ABOUT_FORMULA_NOTE?.trim() || 'off';
  if (!['on', 'off'].includes(value)) throw new Error('ABOUT_FORMULA_NOTE must be on or off.');
  return value === 'on';
}
