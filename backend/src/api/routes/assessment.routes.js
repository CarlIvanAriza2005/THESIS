import { Router } from 'express';
import { createAssessmentController } from '../controllers/assessment.controller.js';

export function createAssessmentRouter(service, { persistent = false } = {}) {
  const router = Router();
  router.post('/exercises/:exerciseId/attempts', createAssessmentController(service, { persistent }));
  if (persistent) router.get('/attempts/:attemptId/diagnostics', async (req, res, next) => {
    try {
      res.json(await service.retrieve({ attemptId: req.params.attemptId, studentId: req.auth.studentId }));
    } catch (error) { next(error); }
  });
  return router;
}
