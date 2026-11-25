// Builds the adviser's AI Output Quality rating sample in docs/ai-rating-sample/ (2026-11-25):
// 30 AI feedback explanations, three per misconception, with the exercise, the student's wrong
// answer step by step, the violation and the explanation, and blank AOQS rating columns.
//   node --env-file=.env scripts/build-ai-rating-sample.js            # plan (READ ONLY, no OpenAI calls)
//   node --env-file=.env scripts/build-ai-rating-sample.js --write    # requests missing explanations, writes the sample
// Explanations already logged (feedback_request_logs: AI-generated, deployed prompt v4, on a
// non-AI exercise) are reused. For each missing one, --write submits a representative wrong
// answer to an active practice exercise and requests its explanation through the app's own
// assessment and feedback services (OpenAIProvider, prompt v4, reviewed fallback as deployed),
// so every request is logged as usual. Wrong answers come from one sample account,
// e2e-test-ai-rating-sample@logic-lab.local: its "e2e-test-" prefix keeps it out of every
// research statistic and the admin dashboard; its password is random and never stored anywhere.
// Refuses on a non-local database unless --allow-remote, and if the sample already exists.
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createPool } from '../src/persistence/pool.js';
import { createRepositories } from '../src/persistence/repositories.js';
import { createAssessmentService } from '../src/application/services/assessment.service.js';
import { createAIFeedbackService } from '../src/application/services/ai-feedback.service.js';
import { OpenAIProvider } from '../src/integrations/ai/providers/openai-provider.js';
import { reviewedFeedback, FALLBACK_APPROVED, FALLBACK_VERSION } from '../src/config/reviewed-feedback.js';
import { hashPassword } from '../src/security/passwords.js';
import { planRatingSample, buildRatingPacket, requestMissingExplanations, loadLoggedExplanations, RATED_PROMPT_VERSION } from '../src/analysis/rating-sample.js';

const args = process.argv.slice(2);
const unknown = args.filter((a, i) => !['--write', '--plan', '--allow-remote', '--seed'].includes(a) && args[i - 1] !== '--seed');
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
const write = args.includes('--write');
const seed = args.includes('--seed') ? args[args.indexOf('--seed') + 1] : 'ai-rating-sample-2026-11-25';
const SAMPLE_EMAIL = 'e2e-test-ai-rating-sample@logic-lab.local';
const outDir = new URL('../../docs/ai-rating-sample/', import.meta.url);
const target = new URL(process.env.DATABASE_URL ?? 'postgres://unset/unset');
console.log(`Mode: ${write ? 'write' : 'plan (read only, no OpenAI calls)'}. Database: ${target.hostname}/${target.pathname.slice(1)}.`);
if (!['localhost', '127.0.0.1', '::1'].includes(target.hostname) && !args.includes('--allow-remote')) throw new Error('Refusing a non-local database without --allow-remote.');

const pool = createPool();
const repositories = createRepositories(pool);
const loggedExplanations = () => loadLoggedExplanations(pool);
const show = c => `${c.formula} ${JSON.stringify(c.variableAssignment)} (${c.version ?? c.exerciseVersion}, L${c.level}, ${c.position ?? 'logged'})`;

try {
  let plan = planRatingSample({ existing: await loggedExplanations(), practiceExercises: await repositories.exerciseCatalog.listValidated(), seed });
  console.log(`\nReused (already logged, AI-generated with ${RATED_PROMPT_VERSION}, non-AI exercise): ${plan.reused.length}`);
  for (const r of plan.reused) console.log(`  ${r.violationIdentifier}: log ${r.logId} on ${show(r)}`);
  const need = plan.generate.reduce((n, g) => n + g.need, 0);
  console.log(`\nTo generate through the feedback service: ${need} (at most ${plan.generate.reduce((n, g) => n + g.candidates.length, 0)} requests with spares)`);
  for (const g of plan.generate) console.log(`  ${g.identifier}: ${g.need}; first cases: ${g.candidates.slice(0, g.need).map(show).join('; ')}`);
  if (plan.shortfall.length) throw new Error(`Not enough wrong-answer cases: ${plan.shortfall.join('; ')}.`);

  if (write) {
    if (existsSync(new URL('rater-packet.html', outDir))) throw new Error('docs/ai-rating-sample/ already holds a sample; move it away first.');
    if (need) {
      if (!process.env.OPENAI_API_KEY?.trim()) throw new Error('OPENAI_API_KEY is not set.');
      let studentId = (await pool.query('SELECT id FROM students WHERE email = $1', [SAMPLE_EMAIL])).rows[0]?.id;
      if (!studentId) {
        studentId = randomUUID();
        await pool.query('INSERT INTO students (id, email, password_hash) VALUES ($1, $2, $3)', [studentId, SAMPLE_EMAIL, await hashPassword(randomBytes(24).toString('base64url'))]);
        console.log(`\nCreated the sample account ${SAMPLE_EMAIL} (test account; random password, not stored).`);
      }
      // The app's own services, wired as in app.js / server.js, with the deployed prompt version.
      const assessmentService = createAssessmentService({ exerciseReader: repositories.exerciseReader, attempts: repositories.attempts });
      const feedbackService = createAIFeedbackService({ assessmentService, provider: new OpenAIProvider(), reviewedFeedback,
        feedbackAudit: repositories.feedbackAudit, fallbackVersion: FALLBACK_APPROVED ? FALLBACK_VERSION : null,
        testRepository: repositories.testRepository, exerciseReader: repositories.exerciseReader, promptVersion: 'v4' });
      const done = await requestMissingExplanations({ plan, assessmentService, feedbackService, studentId,
        log: (identifier, c, status) => console.log(`  ${identifier}: ${show(c)} -> ${status}`) });
      const requests = done.length;
      console.log(`Feedback requests made: ${requests} (each logged in feedback_request_logs).`);
      plan = planRatingSample({ existing: await loggedExplanations(), practiceExercises: [], seed });
    }
    if (plan.generate.some(g => g.need)) throw new Error(`Still missing: ${plan.generate.filter(g => g.need).map(g => `${g.identifier} ${g.need}`).join(', ')}. Nothing written.`);
    const items = plan.reused.map(r => ({ ...r }));
    const sampleAttempts = new Set((await pool.query(`SELECT a.id FROM attempts a JOIN students s ON s.id = a.student_id WHERE s.email = $1`, [SAMPLE_EMAIL])).rows.map(r => r.id));
    for (const item of items) item.origin = sampleAttempts.has(item.attemptId) ? 'generated for this sample (2026-11-25)' : 'already logged';
    const packet = buildRatingPacket({ items, seed, generatedAt: new Date().toISOString(), model: 'gpt-5-mini', promptVersion: RATED_PROMPT_VERSION });
    mkdirSync(outDir, { recursive: true });
    writeFileSync(new URL('rater-packet.html', outDir), packet.html);
    writeFileSync(new URL('rating-sheet.csv', outDir), packet.csv);
    writeFileSync(new URL('key.json', outDir), JSON.stringify(packet.key, null, 2) + '\n');
    console.log(`\nWrote docs/ai-rating-sample/: rater-packet.html (print it), rating-sheet.csv (ratings), key.json (traceability). Items: ${packet.ordered.length}.`);
  }
} finally { await pool.end(); }
