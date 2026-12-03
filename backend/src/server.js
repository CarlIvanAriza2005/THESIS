import { createApp } from './app.js';
import { createPool } from './persistence/pool.js';
import { createRepositories } from './persistence/repositories.js';
import { createJwtAuth } from './security/jwt.js';
import { createAuthService } from './application/services/auth.service.js';
import { OpenAIProvider } from './integrations/ai/providers/openai-provider.js';
import { reviewedFeedback, FALLBACK_APPROVED, FALLBACK_VERSION } from './config/reviewed-feedback.js';
import { loadResearchConsentConfig } from './config/research-consent.js';
import { createResearchConsentService } from './application/services/research-consent.service.js';
import { loadAuthRateLimitPolicy } from './config/auth-rate-limits.js';
import { loadFeedbackPromptVersion } from './integrations/ai/prompts/feedback-v5.js';
import { loadRemediationTargeting } from './application/services/practice-recommendation.service.js';
import { loadAboutFormulaNote } from './config/about-formula-note.js';
import { loadStudyPlan } from './application/services/study-plan.service.js';
import { loadSelfRegistration } from './config/self-registration.js';
import { loadQuickSignIn } from './config/quick-sign-in.js';
import { loadAssessments } from './config/assessments.js';
import { createAdminRepository, adminPseudonymKey } from './persistence/admin-repository.js';

const researchConsentConfig = loadResearchConsentConfig();
const authRateLimitPolicy = loadAuthRateLimitPolicy();
const feedbackPromptVersion = loadFeedbackPromptVersion();
const remediationTargeting = loadRemediationTargeting();
const aboutFormulaNote = loadAboutFormulaNote();
const studyPlan = loadStudyPlan();
const selfRegistration = loadSelfRegistration();
const assessments = loadAssessments();
const quickSignIn = loadQuickSignIn();
const pool = createPool();
const repositories = createRepositories(pool);
// Every request checks the token against the account's current token version (migration 018).
const tokens = createJwtAuth({ secret: process.env.JWT_SECRET, currentVersion: studentId => repositories.students.tokenVersion(studentId) });
const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(proxyHops) || proxyHops < 0) throw new Error('Invalid TRUST_PROXY_HOPS.');
const configuredCorsOrigins = process.env.CORS_ORIGINS?.trim();
if (process.env.NODE_ENV === 'production' && !configuredCorsOrigins) {
  throw new Error('CORS_ORIGINS is required in production.');
}
const app = createApp({ ...repositories, feedbackProvider: new OpenAIProvider(), reviewedFeedback,
  authRateLimitPolicy, feedbackPromptVersion, remediationTargeting, aboutFormulaNote, studyPlan, selfRegistration, assessments, quickSignIn,
  admin: createAdminRepository(pool, { pseudonymKey: adminPseudonymKey(process.env.JWT_SECRET) }),
  researchConsentService: createResearchConsentService({ researchConsents: repositories.researchConsents, config: researchConsentConfig }),
  corsOrigins: configuredCorsOrigins || undefined, trustProxy: proxyHops || false,
  fallbackVersion: FALLBACK_APPROVED ? FALLBACK_VERSION : null, authenticate: tokens.authenticate,
  authService: createAuthService({ students: repositories.students, tokens }) });
const server = app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '0.0.0.0', () => console.log('Assessment API listening.'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  server.close(async () => { await pool.end(); });
});
