import { randomUUID } from 'node:crypto';
import { hashPassword, validatePassword } from '../security/passwords.js';

// Admin accounts for the read-only dashboard (author decision 2026-11-25; migration 016).
// An admin is a students row (email + bcrypt hash, via the app's own password code) listed in
// admin_accounts. Idempotent: an existing admin is left as it is unless updatePassword is given.
// An existing student account is never turned into an admin (its data would then disappear from
// the statistics); use another email. The password is never logged or returned.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createAdmin(pool, { email, password, updatePassword = false }) {
  if (typeof email !== 'string' || email.length > 254 || !EMAIL.test(email)) throw new Error('Give a valid email with --email.');
  try { validatePassword(password); } catch { throw new Error('ADMIN_PASSWORD must have 12-72 characters (UTF-8 bytes); it is not printed.'); }
  const stored = email.toLowerCase();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = (await client.query(`SELECT s.id, a.account_id IS NOT NULL AS admin FROM students s
      LEFT JOIN admin_accounts a ON a.account_id = s.id WHERE s.email = $1 FOR UPDATE OF s`, [stored])).rows[0];
    let status;
    if (existing && !existing.admin) {
      throw new Error(`${stored} is a student account; refusing to make it an admin. Use another email.`);
    } else if (existing) {
      if (updatePassword) await client.query('UPDATE students SET password_hash = $2 WHERE id = $1', [existing.id, await hashPassword(password)]);
      status = updatePassword ? 'password-updated' : 'exists';
    } else {
      const id = randomUUID();
      await client.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [id, stored, await hashPassword(password)]);
      await client.query('INSERT INTO admin_accounts (account_id) VALUES ($1)', [id]);
      status = 'created';
    }
    await client.query('COMMIT');
    return { email: stored, status };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function isAdmin(pool, studentId) {
  return (await pool.query('SELECT 1 FROM admin_accounts WHERE account_id = $1', [studentId])).rows.length > 0;
}
