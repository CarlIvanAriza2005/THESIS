import jwt from 'jsonwebtoken';
import { ApplicationError } from '../application/errors.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DEFAULT_ACCESS_TOKEN_MINUTES = 15;
export const ACCESS_TOKEN_MINUTES_RANGE = Object.freeze({ min: 5, max: 480 });
const validMinutes = value => Number.isInteger(value) && value >= ACCESS_TOKEN_MINUTES_RANGE.min && value <= ACCESS_TOKEN_MINUTES_RANGE.max;

// ACCESS_TOKEN_MINUTES: whole minutes from 5 to 480. Unset or blank keeps the 15-minute
// default; any other value stops startup rather than silently falling back.
export function accessTokenMinutes(env = process.env) {
  const raw = env.ACCESS_TOKEN_MINUTES?.trim();
  if (!raw) return DEFAULT_ACCESS_TOKEN_MINUTES;
  const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!validMinutes(value)) {
    throw new Error(`ACCESS_TOKEN_MINUTES must be a whole number from ${ACCESS_TOKEN_MINUTES_RANGE.min} to ${ACCESS_TOKEN_MINUTES_RANGE.max}.`);
  }
  return value;
}

export function createJwtAuth({ secret, issuer = 'logic-remediation', audience = 'logic-students', lifetimeMinutes = DEFAULT_ACCESS_TOKEN_MINUTES }) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes; generate a random secret.');
  }
  if (!validMinutes(lifetimeMinutes)) throw new TypeError('lifetimeMinutes must be a whole number from 5 to 480.');
  const lifetimeSeconds = lifetimeMinutes * 60;
  return {
    lifetimeSeconds,
    issue(studentId) {
      if (!uuid.test(studentId)) throw new TypeError('Invalid student identity.');
      return jwt.sign({}, secret, { algorithm: 'HS256', subject: studentId, issuer, audience, expiresIn: lifetimeSeconds });
    },
    authenticate(req, _res, next) {
      // Ignore any pre-existing identity; only verified token claims establish it.
      delete req.auth;
      const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
      try {
        if (!match) throw new Error('Missing token.');
        const claims = jwt.verify(match[1], secret, { algorithms: ['HS256'], issuer, audience });
        if (typeof claims !== 'object' || typeof claims.sub !== 'string' || !uuid.test(claims.sub) ||
            !Number.isInteger(claims.exp) || !Number.isInteger(claims.iat)) throw new Error('Invalid claims.');
        req.auth = { studentId: claims.sub.toLowerCase() };
        next();
      } catch {
        next(new ApplicationError(401, 'UNAUTHENTICATED', 'A valid bearer token is required.'));
      }
    },
  };
}
