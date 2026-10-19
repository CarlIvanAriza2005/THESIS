import { Router } from 'express';

export function createResearchConsentRouter(service) {
  const router = Router();
  router.get('/', async (req, res, next) => {
    try { res.json(await service.status(req.auth.studentId)); }
    catch (error) { next(error); }
  });
  router.post('/', async (req, res, next) => {
    try { res.json(await service.accept(req.auth.studentId, req.body)); }
    catch (error) { next(error); }
  });
  return router;
}
