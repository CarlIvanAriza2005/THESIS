export const EVALUATION_LOGIN_IP_LIMIT = 120;
export const EVALUATION_REGISTER_IP_LIMIT = 60;
export const MAX_EVALUATION_WINDOW_MS = 8 * 60 * 60 * 1000;

function utcTimestamp(value, name) {
  const milliseconds = Date.parse(value);
  const canonical = value.includes('.') ? value : value.replace(/Z$/, '.000Z');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) ||
      !Number.isFinite(milliseconds) || new Date(milliseconds).toISOString() !== canonical) {
    throw new Error(`${name} must be an ISO UTC timestamp, for example 2026-10-15T01:00:00Z.`);
  }
  return milliseconds;
}

// No dates means ordinary operation. A bounded schedule cannot become a
// permanent evaluation-mode switch accidentally left enabled after the study.
export function loadAuthRateLimitPolicy(env = process.env) {
  const startsAt = env.AUTH_EVALUATION_STARTS_AT?.trim() || '';
  const endsAt = env.AUTH_EVALUATION_ENDS_AT?.trim() || '';
  if (!startsAt && !endsAt) return Object.freeze({ evaluation: null });
  if (!startsAt || !endsAt) throw new Error('Set both AUTH_EVALUATION_STARTS_AT and AUTH_EVALUATION_ENDS_AT.');
  const startsAtMs = utcTimestamp(startsAt, 'AUTH_EVALUATION_STARTS_AT');
  const endsAtMs = utcTimestamp(endsAt, 'AUTH_EVALUATION_ENDS_AT');
  if (endsAtMs <= startsAtMs || endsAtMs - startsAtMs > MAX_EVALUATION_WINDOW_MS) {
    throw new Error('The authentication evaluation window must be positive and at most 8 hours.');
  }
  return Object.freeze({ evaluation: Object.freeze({ startsAtMs, endsAtMs }) });
}
