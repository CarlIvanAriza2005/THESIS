import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashPassword, validatePassword, verifyPassword } from '../security/passwords.js';

// Pre-created participant accounts (author decision 2026-11-25: students do not register).
// Defaults: 35 accounts Student1@gmail.com .. Student35@gmail.com, display name "Student",
// participant codes Student1 .. Student35, one password from PARTICIPANT_PASSWORD.
// The password is hashed with the app's bcrypt code (cost 12) and is never logged; it is
// written only into the slips file, which lives in the gitignored backend/private/.
// The system sends no email, so these addresses are only sign-in names.
export const PARTICIPANT_DEFAULTS = Object.freeze({ count: 35, start: 1, prefix: 'Student', domain: 'gmail.com', name: 'Student' });
export const SLIP_INSTRUCTION = 'Sign in, tick the consent box, then start the pre-test. Use Student__ (your number) as your Respondent code in the questionnaire.';
export const SLIPS_PER_PAGE = 10;

export function participantList({ count, start, prefix, domain } = PARTICIPANT_DEFAULTS) {
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new Error('count must be a whole number from 1 to 500.');
  if (!Number.isInteger(start) || start < 0) throw new Error('start must be a whole number, 0 or more.');
  if (!/^[A-Za-z0-9._-]{1,40}$/.test(prefix)) throw new Error('prefix may use letters, digits, ".", "_" and "-" only.');
  if (!/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(domain)) throw new Error('domain must look like example.com.');
  return Array.from({ length: count }, (_, i) => {
    const code = `${prefix}${start + i}`;
    return { code, email: `${code}@${domain}` };
  });
}

// Creates each missing account; skips emails that already exist (stored emails are lowercase,
// sign-in lowercases what is typed). An existing account counts as usable only if the
// password still matches, so a slip never shows a password that would not work.
// The participant code (migration 016, shown on the admin dashboard instead of the email) is
// stored with each new account, and recorded on an existing usable account that has none.
export async function createParticipants(pool, { participants, password, name = PARTICIPANT_DEFAULTS.name, dryRun = false }) {
  validatePassword(password);
  const results = [];
  for (const { code, email } of participants) {
    const stored = email.toLowerCase();
    const existing = (await pool.query('SELECT id, password_hash AS "passwordHash", participant_code AS "participantCode" FROM students WHERE email = $1', [stored])).rows[0];
    if (existing) {
      const usable = await verifyPassword(password, existing.passwordHash);
      const codeRecorded = usable && !existing.participantCode && !dryRun
        ? (await pool.query('UPDATE students SET participant_code = $2 WHERE id = $1 AND participant_code IS NULL RETURNING id', [existing.id, code])).rows.length > 0 : false;
      results.push({ code, email, status: usable ? 'existing' : 'existing-other-password', usable, codeRecorded });
      continue;
    }
    if (dryRun) { results.push({ code, email, status: 'would-create', usable: true }); continue; }
    const { rows } = await pool.query(`INSERT INTO students (id, email, password_hash, full_name, participant_code) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (email) DO NOTHING RETURNING id`, [randomUUID(), stored, await hashPassword(password), name, code]);
    results.push(rows.length ? { code, email, status: 'created', usable: true }
      : { code, email, status: 'existing-other-password', usable: false });   // created concurrently elsewhere
  }
  return results;
}

const csvCell = value => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
export function participantsCsv(rows) {
  return ['email,participantCode', ...rows.map(r => `${csvCell(r.email)},${csvCell(r.code)}`)].join('\n') + '\n';
}

const html = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A4, 10 slips per page (2 columns x 5 rows, cut along the dashed lines).
export function slipsHtml(rows, { password, siteUrl, date }) {
  const pages = [];
  for (let i = 0; i < rows.length; i += SLIPS_PER_PAGE) pages.push(rows.slice(i, i + SLIPS_PER_PAGE));
  const slip = r => `<div class="slip"><p class="site">${html(siteUrl)}</p>
<p><span>Email</span> <strong>${html(r.email)}</strong></p>
<p><span>Password</span> <strong>${html(password)}</strong></p>
<p class="line">${html(SLIP_INSTRUCTION)}</p></div>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Participant slips ${html(date)}</title>
<style>
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
.page { width: 210mm; height: 297mm; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(5, 1fr); page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
.slip { border: 1px dashed #777; padding: 6mm 7mm; font-size: 11pt; line-height: 1.35; overflow: hidden; }
.slip p { margin: 0 0 2.2mm; }
.slip span { display: inline-block; min-width: 20mm; color: #444; }
.slip strong { font-family: "Courier New", monospace; font-size: 12pt; }
.site { font-weight: bold; word-break: break-all; }
.line { font-size: 10pt; margin-top: 3mm; }
@media screen { body { background: #ddd; } .page { background: #fff; margin: 10mm auto; } }
</style></head><body>
${pages.map(page => `<section class="page">\n${page.map(slip).join('\n')}\n</section>`).join('\n')}
</body></html>
`;
}

// Arguments: --count N --start N --prefix TEXT --domain TEXT --name TEXT --site-url URL
//            --out DIR --dry-run. The password comes only from env.PARTICIPANT_PASSWORD.
export function parseParticipantArgs(args, env = process.env) {
  const valued = ['--count', '--start', '--prefix', '--domain', '--name', '--site-url', '--out'];
  const options = { ...PARTICIPANT_DEFAULTS, dryRun: false, siteUrl: null, out: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--dry-run') { options.dryRun = true; continue; }
    if (!valued.includes(a) || i + 1 >= args.length) throw new Error(`Unknown or incomplete argument: ${a}`);
    const v = args[++i];
    if (a === '--count' || a === '--start') options[a.slice(2)] = Number(v);
    else if (a === '--site-url') options.siteUrl = v;
    else options[a.slice(2)] = v;
  }
  if (typeof options.name !== 'string' || !/^[^\u0000-\u001f\u007f<>]{1,100}$/.test(options.name.trim())) throw new Error('name must be 1-100 characters without markup.');
  options.name = options.name.trim();
  if (!options.siteUrl) options.siteUrl = env.CORS_ORIGINS?.split(',').map(s => s.trim()).find(Boolean) ?? null;
  if (!options.siteUrl || !/^https?:\/\/\S+$/.test(options.siteUrl)) throw new Error('Give the site URL for the slips with --site-url https://... (or set CORS_ORIGINS).');
  return options;
}

const localDate = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// The command behind scripts/create-participants.js. log() receives only counts, codes,
// emails and file paths, never the password.
export async function runParticipantsCommand({ pool, args = [], env = process.env, outDir, log = console.log, now = new Date() }) {
  const password = env.PARTICIPANT_PASSWORD;
  if (!password) throw new Error('Set PARTICIPANT_PASSWORD in backend/.env (it is never printed).');
  try { validatePassword(password); } catch { throw new Error('PARTICIPANT_PASSWORD must have 12-72 characters (UTF-8 bytes); it is not printed.'); }
  const options = parseParticipantArgs(args, env);
  const participants = participantList(options);
  const results = await createParticipants(pool, { participants, password, name: options.name, dryRun: options.dryRun });
  const count = status => results.filter(r => r.status === status).length;
  const summary = { mode: options.dryRun ? 'dry-run' : 'write', requested: results.length, created: count('created'), wouldCreate: count('would-create'),
    existing: count('existing'), codesRecorded: results.filter(r => r.codeRecorded).length, existingOtherPassword: results.filter(r => r.status === 'existing-other-password').map(r => r.email) };
  log(`${options.dryRun ? 'Dry run: would create' : 'Created'} ${options.dryRun ? summary.wouldCreate : summary.created} of ${summary.requested} accounts; ${summary.existing} already existed with this password.`);
  if (summary.codesRecorded) log(`Recorded the participant code on ${summary.codesRecorded} existing account(s).`);
  if (summary.existingOtherPassword.length) log(`Already taken with a different password (left unchanged, no slip): ${summary.existingOtherPassword.join(', ')}`);
  if (options.dryRun) return { ...summary, files: null };
  const usable = results.filter(r => r.usable);
  const dir = options.out ?? outDir, date = localDate(now);
  mkdirSync(dir, { recursive: true });
  const csvPath = join(dir, `participants-${date}.csv`), slipsPath = join(dir, `slips-${date}.html`);
  writeFileSync(csvPath, participantsCsv(usable));
  writeFileSync(slipsPath, slipsHtml(usable, { password, siteUrl: options.siteUrl, date }));
  log(`Wrote ${csvPath} (${usable.length} rows: email, participant code) and ${slipsPath} (${Math.ceil(usable.length / SLIPS_PER_PAGE)} A4 page(s); site URL ${options.siteUrl}). Both are gitignored; the slips contain the password.`);
  return { ...summary, files: { csv: csvPath, slips: slipsPath } };
}
