import jwt from 'jsonwebtoken';
import { ApplicationError } from '../application/errors.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Sign-in tokens have no expiry (author decision 2026-11-26): a student stays signed in until
// they sign out or close the browser tab (the frontend keeps the token in sessionStorage).

// Session revocation (author decision 2026-11-30, migration 018): a token carries the account's
// token version (claim tv; absent on older tokens = 0). With currentVersion (studentId -> the
// account's version, or null for no account), a token whose version differs is refused, so a
// password change or "Sign out of all devices" ends every earlier session.

export function createJwtAuth({ secret, issuer = 'logic-remediation', audience = 'logic-students', currentVersion = null }) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes; generate a random secret.');
  }
  return {
    issue(studentId, version = 0) {
      if (!uuid.test(studentId)) throw new TypeError('Invalid student identity.');
      if (!Number.isInteger(version) || version < 0) throw new TypeError('Invalid token version.');
      return jwt.sign({ tv: version }, secret, { algorithm: 'HS256', subject: studentId, issuer, audience });
    },
    async authenticate(req, _res, next) {
      // Ignore any pre-existing identity; only verified token claims establish it.
      delete req.auth;
      const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
      const refuse = () => next(new ApplicationError(401, 'UNAUTHENTICATED', 'A valid bearer token is required.'));
      let studentId, version;
      try {
        if (!match) throw new Error('Missing token.');
        const claims = jwt.verify(match[1], secret, { algorithms: ['HS256'], issuer, audience });
        // Tokens issued before 2026-11-26 still carry exp; jwt.verify rejects them once it passes.
        if (typeof claims !== 'object' || typeof claims.sub !== 'string' || !uuid.test(claims.sub) ||
            !Number.isInteger(claims.iat)) throw new Error('Invalid claims.');
        studentId = claims.sub.toLowerCase(); version = claims.tv ?? 0;
        if (!Number.isInteger(version) || version < 0) throw new Error('Invalid token version.');
      } catch { return refuse(); }
      if (currentVersion) {
        // A failed lookup is a server error (500), not a signed-out student.
        let current;
        try { current = await currentVersion(studentId); } catch (error) { return next(error); }
        if (current !== version) return refuse();   // revoked, or no such account
      }
      req.auth = { studentId };
      next();
    },
  };
}
