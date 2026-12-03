import {createCTARouter} from './api/routes/cta.routes.js';
import express from 'express';
import { createAssessmentService } from './application/services/assessment.service.js';
import { ApplicationError } from './application/errors.js';
import { createAssessmentRouter } from './api/routes/assessment.routes.js';
import { createExerciseRouter } from './api/routes/exercise.routes.js';
import { createAIFeedbackService } from './application/services/ai-feedback.service.js';
import { createAuthRateLimits } from './security/auth-rate-limits.js';
import { createCors } from './security/cors.js';
import { createTestRouter } from './api/routes/test.routes.js';
import { createResearchConsentRouter } from './api/routes/research-consent.routes.js';
import { createResearchConsentService } from './application/services/research-consent.service.js';
import { createPracticeRecommendationService } from './application/services/practice-recommendation.service.js';
import { createStudyPlanService } from './application/services/study-plan.service.js';
import { createStudyPlanRouter } from './api/routes/study-plan.routes.js';
import { createAccountRouter } from './api/routes/account.routes.js';
import { createLearningHistoryRouter } from './api/routes/learning-history.routes.js';
import { createProfileService } from './application/services/profile.service.js';
import { createDashboardService } from './application/services/dashboard.service.js';
import { REGISTRATION_CLOSED_MESSAGE } from './config/self-registration.js';
import { createAdminRouter } from './api/routes/admin.routes.js';
import { ASSESSMENTS_OFF_MESSAGE } from './config/assessments.js';

// Everything that teaches or gives feedback refuses with 409 PRETEST_REQUIRED until the
// student has submitted a pre-test, so nothing taught in practice can reach the pre-test:
// practice exercises (list and detail), practice submissions and diagnostics, AI
// explanations and their ratings, about-formula notes, suggested practice, the Study Plan
// and the learning history (which replays explanations). Prefix matches. Consent, profile,
// dashboard, the progress summary, tests and CTA stay reachable. Any new endpoint that
// teaches truth rules (glossary meanings, lesson cards) must sit under one of these paths
// or be added here.
export const PRACTICE_PATHS = Object.freeze(['/exercises', '/attempts', '/study-plan', '/progress/history']);

// Production supplies JWT middleware and repositories. Diagnostic-only mode is
// explicit and confined to the earlier nonpersistent integration harness.
export function createApp({ exerciseReader, exerciseCatalog, students, progressReader, testRepository, ctaRepository, feedbackProvider, reviewedFeedback = {}, feedbackAudit, fallbackVersion = null, attempts, authService, authRateLimitPolicy, authRateLimitNow, researchConsentService = createResearchConsentService(), feedbackPromptVersion = 'v4', remediationTargeting = false, aboutFormulaNote = false, studyPlan = false, selfRegistration = true, assessments = true, quickSignIn = false, admin = null, diagnosticOnly = false, corsOrigins = '', trustProxy = false, authenticate = (_req, _res, next) => next() }) {
  if (!attempts && !diagnosticOnly) throw new Error('Attempt repository is required.');
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(createCors(corsOrigins));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/v1', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const limits = authService ? createAuthRateLimits({ policy: authRateLimitPolicy, now: authRateLimitNow }) : null;
  if (limits) {
    // Before parsing and credential work, so malformed POSTs also count.
    app.post('/api/v1/auth/login', limits.login);
    app.post('/api/v1/auth/register', limits.register);
    if (quickSignIn) app.post('/api/v1/auth/quick', limits.register);   // it creates an account too
  }
  app.use(express.json());
  if (authService) {
    // STUDENT_SELF_REGISTRATION=false: participants use pre-created accounts, so sign-up is
    // refused before any parsing or account work; the register page reads this status.
    app.get('/api/v1/auth/registration', (_req, res) => res.json({ open: selfRegistration === true, ...(quickSignIn ? { quickSignIn: true } : {}) }));
    // QUICK_SIGN_IN=on (config/quick-sign-in.js): one click, no credentials, next number.
    if (quickSignIn) app.post('/api/v1/auth/quick', async (_req, res, next) => {
      try { res.status(201).json(await authService.quickSignIn()); } catch (error) { next(error); }
    });
    app.post('/api/v1/auth/register', async (req, res, next) => {
      if (selfRegistration !== true) return next(new ApplicationError(403, 'REGISTRATION_CLOSED', REGISTRATION_CLOSED_MESSAGE));
      try { res.status(201).json(await authService.register(req.body)); } catch (error) { next(error); }
    });
    app.post('/api/v1/auth/login', limits.loginAccount, async (req, res, next) => {
      try { res.json(await authService.login(req.body)); } catch (error) { next(error); }
    });
  }
  app.use('/api/v1', authenticate, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (typeof req.auth?.studentId !== 'string' || !req.auth.studentId.trim()) {
      return next(new ApplicationError(401, 'UNAUTHENTICATED', 'Authentication required.'));
    }
    next();
  });
  // The signed-in account's role, so the frontend shows the admin dashboard or the student flow.
  app.get('/api/v1/session', async (req, res, next) => {
    try { res.json({ role: admin && await admin.isAdmin(req.auth.studentId) ? 'admin' : 'student' }); } catch (error) { next(error); }
  });
  // "Sign out of all devices" (author decision 2026-11-30): ends every session of this account,
  // this one included. Before the admin and consent guards, so every account can use it.
  if (students?.revokeSessions) app.post('/api/v1/session/revoke', async (req, res, next) => {
    try { await students.revokeSessions(req.auth.studentId); res.status(204).end(); } catch (error) { next(error); }
  });
  if (admin) {
    // Read-only admin dashboard (author decision 2026-11-25): students get 403 there, and admin
    // accounts get 403 on every student route (they never use the student flow).
    app.use('/api/v1/admin', createAdminRouter(admin));
    app.use('/api/v1', async (req, _res, next) => {
      try {
        if (await admin.isAdmin(req.auth.studentId)) throw new ApplicationError(403, 'ADMIN_ACCOUNT', 'Admin accounts use the admin dashboard only.');
        next();
      } catch (error) { next(error); }
    });
  }
  // Both existing and new accounts can review/accept information, including
  // accounts with an active test. The server gates learning writes and reads.
  app.use('/api/v1/research/consent', createResearchConsentRouter(researchConsentService));
  app.use('/api/v1', async (req, _res, next) => {
    try { await researchConsentService.requireAccepted(req.auth.studentId); next(); }
    catch (error) { next(error); }
  });
  const assessmentService = createAssessmentService({ exerciseReader, attempts });
  // Proposed remediation-v2 Study Plan (default off; STUDY_PLAN), shared with the dashboard.
  const studyPlanService = createStudyPlanService({ enabled: studyPlan === true, attempts, progressReader, exerciseCatalog });
  // Profile and dashboard stay available during an active test (before that guard).
  if (students && testRepository && progressReader) app.use('/api/v1', createAccountRouter({
    profileService: createProfileService({ students, reissue: authService?.reissue ? studentId => authService.reissue(studentId) : null }),
    dashboardService: createDashboardService({ students, testRepository, progressReader, studyPlanService, ctaRepository, assessments }) }));
  // ASSESSMENTS=off (config/assessments.js): nothing new can be started; a test in progress can be finished.
  const assessmentsOff = (_req, _res, next) => next(new ApplicationError(409, 'ASSESSMENTS_OFF', ASSESSMENTS_OFF_MESSAGE));
  if (testRepository && !assessments) {
    app.get('/api/v1/tests/sets', (_req, res) => res.json({ testSets: [], posttestLocked: false }));
    app.post('/api/v1/tests/sessions', assessmentsOff);
  }
  if(testRepository) {
    app.use('/api/v1/tests',createTestRouter(testRepository));
    app.use('/api/v1',async(req,_res,next)=>{
      try {
        if(await testRepository.active(req.auth.studentId)) throw new ApplicationError(409,'TEST_ACTIVE','Complete your active test before returning to practice.');
        next();
      } catch(error) { next(error); }
    });
  }
  if (!assessments) app.use('/api/v1/cta', assessmentsOff);
  if (ctaRepository) app.use('/api/v1/cta',createCTARouter(ctaRepository));
  if (progressReader) app.get('/api/v1/progress', async (req, res, next) => {
    try { res.json({ connectives: await progressReader.findForStudent(req.auth.studentId) }); }
    catch (error) { next(error); }
  });
  // Practice opens after the pre-test, enforced here like the post-test lock: see PRACTICE_PATHS.
  if (testRepository && assessments) app.use(PRACTICE_PATHS.map(path => `/api/v1${path}`), async (req, _res, next) => {
    try {
      if (!(await testRepository.pretestSubmitted(req.auth.studentId))) throw new ApplicationError(409, 'PRETEST_REQUIRED', 'Practice opens after the pre-test.');
      next();
    } catch (error) { next(error); }
  });
  app.use('/api/v1', createAssessmentRouter(assessmentService, { persistent: Boolean(attempts) }));
  if (exerciseCatalog && feedbackProvider) app.use('/api/v1', createExerciseRouter({ exerciseReader, exerciseCatalog, assessmentService, aboutFormulaEnabled: aboutFormulaNote === true,
    practiceRecommendations: createPracticeRecommendationService({ enabled: remediationTargeting === true, assessmentService, exerciseCatalog }),
    feedbackService: createAIFeedbackService({ assessmentService, provider: feedbackProvider, reviewedFeedback, feedbackAudit, fallbackVersion, testRepository,
      exerciseReader, promptVersion: feedbackPromptVersion }) }));
  if (attempts && progressReader && exerciseCatalog) app.use('/api/v1', createStudyPlanRouter(studyPlanService));
  if (attempts && exerciseReader && feedbackAudit) app.use('/api/v1', createLearningHistoryRouter({ attempts, exerciseReader, feedbackAudit }));
  app.use((_req, _res, next) => next(new ApplicationError(404, 'NOT_FOUND', 'Route not found.')));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Malformed JSON body.' } });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'REQUEST_TOO_LARGE', message: 'Request body too large.' } });
    }
    const known = error instanceof ApplicationError;
    res.status(known ? error.status : 500).json({ error: {
      code: known ? error.code : 'INTERNAL_ERROR',
      message: known ? error.message : 'Unable to assess the response.',
    } });
  });
  return app;
}
