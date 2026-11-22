import { Router } from 'express';
import { ApplicationError } from '../../application/errors.js';
import { exerciseView } from './exercise.routes.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Mistake review, remediation history, and explanation ratings for the student's
// own practice. Mounted after the active-test guard. Attempts on exercises that
// are now reserved for a test are omitted, so test content can't surface here.
export function createLearningHistoryRouter({ attempts, exerciseReader, feedbackAudit }) {
  const router = Router();
  router.get('/progress/history', async (req, res, next) => {
    try {
      const { mistakes, remediation } = await attempts.recentHistory(req.auth.studentId);
      const visible = [];
      for (const m of mistakes) {
        const exercise = await exerciseReader.findById(m.exerciseId);
        if (!exercise) continue;
        const view = exerciseView(exercise);
        visible.push({ attemptId: m.attemptId, submittedAt: m.submittedAt, targetConnective: m.targetConnective, difficultyLevel: m.difficultyLevel,
          formulaTex: view.formulaTex, variableAssignment: view.variableAssignment, studentAnswer: m.studentAnswer, correctValue: m.correctValue,
          explanation: m.explanation ?? null, explanationStatus: m.explanationStatus ?? null, helpfulness: m.helpfulness ?? null });
      }
      res.json({ mistakes: visible, remediation });
    } catch (error) { next(error); }
  });
  router.post('/attempts/:attemptId/explanation/rating', async (req, res, next) => {
    try {
      if (!uuid.test(req.params.attemptId)) throw new ApplicationError(400, 'INVALID_REQUEST', 'attemptId must be a UUID.');
      const body = req.body;
      if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 || !['helpful', 'not-helpful'].includes(body.rating)) {
        throw new ApplicationError(400, 'INVALID_REQUEST', 'Supply rating: helpful or not-helpful.');
      }
      const rating = await feedbackAudit.rate(req.params.attemptId, req.auth.studentId, body.rating);
      if (!rating) throw new ApplicationError(404, 'NOT_FOUND', 'No delivered explanation to rate for this attempt.');
      res.json({ attemptId: req.params.attemptId, rating });
    } catch (error) { next(error); }
  });
  return router;
}
