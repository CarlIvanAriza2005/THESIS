import bcrypt from 'bcrypt';

// Native bcrypt (same hashes and cost as the earlier bcryptjs) works outside the main thread, so a
// class signing in together does not stop everyone else's requests. One check runs at a time: more
// at once would not finish sooner on a small server and would starve the other requests.
let last = Promise.resolve();
function queued(work) {
  const result = last.then(work);
  last = result.catch(() => {});
  return result;
}

// Engineering security default, unrelated to assessment/mastery policy.
export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new TypeError('Password must contain at least 12 characters and at most 72 UTF-8 bytes.');
  }
}
export async function hashPassword(password) {
  validatePassword(password);
  return queued(() => bcrypt.hash(password, 12));
}
export async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) return false;
  return queued(() => bcrypt.compare(password, hash));
}
