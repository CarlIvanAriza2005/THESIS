import { ApplicationError } from '../../application/errors.js';

export function createAssessmentController(service, { persistent = false } = {}) {
  return async function submitResponse(req, res, next) {
    try {
      if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object' ||
          Object.keys(req.body).length !== 1 || !Object.hasOwn(req.body, 'response')) {
        throw new ApplicationError(400, 'INVALID_REQUEST', 'Request must contain only the response field.');
      }
      const result = await service.submit({ exerciseId: req.params.exerciseId, response: req.body.response, studentId: req.auth.studentId });
      if (persistent) res.location(result.diagnosticUrl);
      res.status(persistent ? 201 : 200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
