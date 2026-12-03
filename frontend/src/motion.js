// "Reduce motion" (2026-12-01): turns off the card pop-in animations. Saved on this device only.
// The device's own reduced-motion setting is honoured in CSS as well, whatever this says.
const KEY = 'logic-lab-reduce-motion';

export function reduceMotion() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function applyMotion(reduce = reduceMotion()) {
  if (reduce) document.documentElement.dataset.motion = 'reduce';
  else delete document.documentElement.dataset.motion;
}

export function setReduceMotion(reduce) {
  try { if (reduce) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* storage blocked: applies until reload */ }
  applyMotion(reduce);
}
