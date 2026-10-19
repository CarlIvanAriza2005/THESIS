import bcrypt from 'bcryptjs';

// Engineering security default, unrelated to assessment/mastery policy.
export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new TypeError('Password must contain at least 12 characters and at most 72 UTF-8 bytes.');
  }
}
export async function hashPassword(password) {
  validatePassword(password);
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) return false;
  return bcrypt.compare(password, hash);
}
