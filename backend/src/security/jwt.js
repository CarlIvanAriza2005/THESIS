import jwt from 'jsonwebtoken';
import { ApplicationError } from '../application/errors.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Sign-in tokens have no expiry (author decision 2026-11-26): a student stays signed in until
// they sign out or close the browser tab (the frontend keeps the token in sessionStorage).

export function createJwtAuth({ secret, issuer = 'logic-remediation', audience = 'logic-students' }) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes; generate a random secret.');
  }
  return {
    issue(studentId) {
      if (!uuid.test(studentId)) throw new TypeError('Invalid student identity.');
      return jwt.sign({}, secret, { algorithm: 'HS256', subject: studentId, issuer, audience });
    },
    authenticate(req, _res, next) {
      // Ignore any pre-existing identity; only verified token claims establish it.
      delete req.auth;
      const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
      try {
        if (!match) throw new Error('Missing token.');
        const claims = jwt.verify(match[1], secret, { algorithms: ['HS256'], issuer, audience });
        // Tokens issued before 2026-11-26 still carry exp; jwt.verify rejects them once it passes.
        if (typeof claims !== 'object' || typeof claims.sub !== 'string' || !uuid.test(claims.sub) ||
            !Number.isInteger(claims.iat)) throw new Error('Invalid claims.');
        req.auth = { studentId: claims.sub.toLowerCase() };
        next();
      } catch {
        next(new ApplicationError(401, 'UNAUTHENTICATED', 'A valid bearer token is required.'));
      }
    },
  };
}
