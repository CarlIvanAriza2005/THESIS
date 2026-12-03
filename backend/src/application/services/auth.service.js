import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword, validatePassword } from '../../security/passwords.js';
import { ApplicationError } from '../errors.js';

function credentials(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== 2 || !Object.hasOwn(body, 'email') || !Object.hasOwn(body, 'password') ||
      typeof body.email !== 'string' || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    throw new ApplicationError(400, 'INVALID_REQUEST', 'Supply email and password only.');
  }
  try { validatePassword(body.password); } catch (error) {
    throw new ApplicationError(400, 'INVALID_REQUEST', error.message);
  }
  return { email: body.email.toLowerCase(), password: body.password };
}
// Optional display text: trimmed, 1-100 characters, no control characters or markup.
export function profileText(value, field) {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return null;
  if (typeof value !== 'string' || !/^[^\u0000-\u001f\u007f<>]{1,100}$/.test(value.trim())) {
    throw new ApplicationError(400, 'INVALID_REQUEST', `${field} must be 1-100 characters without markup.`);
  }
  return value.trim();
}
// Registration also accepts an optional full name and school/section; login does not.
function registration(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !['email', 'password', 'fullName', 'schoolSection'].includes(key))) {
    throw new ApplicationError(400, 'INVALID_REQUEST', 'Supply email, password, and optional fullName and schoolSection only.');
  }
  return { ...credentials({ email: body.email, password: body.password }),
    fullName: profileText(body.fullName, 'fullName'), schoolSection: profileText(body.schoolSection, 'schoolSection') };
}
export function createAuthService({ students, tokens }) {
  // Comparable bcrypt work for nonexistent accounts; generated once per service.
  const dummyHash = hashPassword(randomUUID());
  return {
    async register(body) {
      const { email, password, fullName, schoolSection } = registration(body);
      const studentId = randomUUID();
      const passwordHash = await hashPassword(password);
      try { await students.create({ studentId, email, passwordHash, fullName, schoolSection }); } catch (error) {
        if (error.code === '23505') throw new ApplicationError(409, 'ACCOUNT_EXISTS', 'Account already exists.');
        throw error;
      }
      return { studentId };
    },
    async login(body) {
      const { email, password } = credentials(body);
      const student = await students.findByEmail(email);
      const matches = await verifyPassword(password, student?.passwordHash ?? await dummyHash);
      if (!student || !matches) throw new ApplicationError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      // No expiresIn: tokens do not expire (see security/jwt.js); the token version lets them be revoked.
      return { accessToken: tokens.issue(student.studentId, student.tokenVersion ?? 0), tokenType: 'Bearer' };
    },
    // A new numbered account without credentials: only its token can open it.
    async quickSignIn() {
      const studentId = randomUUID();
      const participantCode = await students.createNumbered(studentId);
      return { accessToken: tokens.issue(studentId, 0), tokenType: 'Bearer', participantCode };
    },
    // A token at the account's current version, e.g. after a password change revoked the old ones.
    async reissue(studentId) {
      const version = await students.tokenVersion(studentId);
      if (version === null) throw new ApplicationError(401, 'UNAUTHENTICATED', 'A valid bearer token is required.');
      return { accessToken: tokens.issue(studentId, version), tokenType: 'Bearer' };
    },
  };
}
