import { createHmac, randomBytes } from 'node:crypto';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { EVALUATION_LOGIN_IP_LIMIT, EVALUATION_REGISTER_IP_LIMIT } from '../config/auth-rate-limits.js';

export const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_ATTEMPT_LIMIT = 10;
export const REGISTER_ATTEMPT_LIMIT = 15;
// One-click sign-in (QUICK_SIGN_IN=on): a class on one Wi-Fi, with no session dates to configure.
// The route exists only while the switch is on; password limits are unaffected.
export const QUICK_ATTEMPT_LIMIT = 60;
export const LOGIN_ACCOUNT_ATTEMPT_LIMIT = 10;

// Independent process-local stores. IP protection runs before JSON parsing;
// account protection runs after parsing, before any credential work. Both count
// every admitted request, including successful and still-in-flight requests.
export function createAuthRateLimits({ policy = { evaluation: null }, now = Date.now } = {}) {
  const evaluationActive = () => {
    const time = now();
    return policy.evaluation && time >= policy.evaluation.startsAtMs && time < policy.evaluation.endsAtMs;
  };
  const limiter = (limit, action, identifier, options = {}) => rateLimit({
    windowMs: AUTH_RATE_WINDOW_MS,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    identifier,
    message: { error: { code: 'AUTH_RATE_LIMITED',
      message: `Too many ${action} attempts. Please wait up to 15 minutes before trying again.` } },
    ...options,
  });
  // HMAC avoids storing raw email addresses as limiter keys. The ephemeral key
  // shares the lifetime of the in-memory stores; it is not an account identifier.
  const accountKeySecret = randomBytes(32);
  return {
    // Dynamic limits reuse the same counters when the schedule starts/expires.
    login: limiter(() => evaluationActive() ? EVALUATION_LOGIN_IP_LIMIT : LOGIN_ATTEMPT_LIMIT, 'sign-in', 'login-ip'),
    register: limiter(() => evaluationActive() ? EVALUATION_REGISTER_IP_LIMIT : REGISTER_ATTEMPT_LIMIT, 'registration', 'registration-ip'),
    quick: limiter(QUICK_ATTEMPT_LIMIT, 'sign-in', 'quick-ip'),
    loginAccount: limiter(LOGIN_ACCOUNT_ATTEMPT_LIMIT, 'sign-in', 'login-account', {
      keyGenerator(req) {
        const email = req.body?.email;
        if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return `invalid:${ipKeyGenerator(req.ip)}`;
        }
        // Match auth.service.js exactly: case-insensitive, without stripping
        // aliases, punctuation, or whitespace that authentication rejects.
        return `account:${createHmac('sha256', accountKeySecret).update(email.toLowerCase()).digest('hex')}`;
      },
    }),
  };
}
