import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

// Profile and dashboard. Mounted after authentication and consent, before the
// active-test guard, so a student mid-test can still see "Continue your test".
export function createAccountRouter({ profileService, dashboardService }) {
  const router = Router();
  const handle = fn => async (req, res, next) => { try { await fn(req, res); } catch (error) { next(error); } };
  // Process-local, like the other limits: 10 password-change attempts per student per 15 minutes.
  const passwordLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
    keyGenerator: req => `password:${req.auth.studentId}`,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many password change attempts. Please wait before trying again.' } } });
  router.get('/profile', handle(async (req, res) => res.json(await profileService.get(req.auth.studentId))));
  router.put('/profile', handle(async (req, res) => res.json(await profileService.update(req.auth.studentId, req.body))));
  router.post('/profile/password', passwordLimit, handle(async (req, res) => res.json(await profileService.changePassword(req.auth.studentId, req.body))));
  router.get('/dashboard', handle(async (req, res) => res.json(await dashboardService.summary(req.auth.studentId))));
  return router;
}
