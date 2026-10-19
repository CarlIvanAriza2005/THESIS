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
export function createAuthService({ students, tokens }) {
  // Comparable bcrypt work for nonexistent accounts; generated once per service.
  const dummyHash = hashPassword(randomUUID());
  return {
    async register(body) {
      const { email, password } = credentials(body);
      const studentId = randomUUID();
      const passwordHash = await hashPassword(password);
      try { await students.create({ studentId, email, passwordHash }); } catch (error) {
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
      return { accessToken: tokens.issue(student.studentId), tokenType: 'Bearer', expiresIn: 900 };
    },
  };
}
