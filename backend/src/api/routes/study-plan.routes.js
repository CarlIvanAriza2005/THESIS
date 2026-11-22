import { Router } from 'express';

// GET /study-plan: the authenticated student's own remediation episodes.
// Mounted after the authentication, consent, and active-test guards.
export function createStudyPlanRouter(studyPlanService) {
  const router = Router();
  router.get('/study-plan', async (req, res, next) => {
    try { res.json(await studyPlanService.plan(req.auth.studentId)); }
    catch (error) { next(error); }
  });
  return router;
}
