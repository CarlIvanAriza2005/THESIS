import { Router } from 'express';
import { ApplicationError } from '../../application/errors.js';
import { adminDashboard, studentDetail } from '../../analysis/admin-dashboard.js';

// Read-only admin dashboard (author decision 2026-11-25). Every route checks the admin role in
// the database (admin_accounts) on each call: students get 403. Only GET exists; any other method
// answers 405, and the data is read in one READ ONLY transaction (collectRemediationExport).
export function createAdminRouter(admin) {
  const router = Router();
  router.use(async (req, _res, next) => {
    try {
      if (!(await admin.isAdmin(req.auth.studentId))) throw new ApplicationError(403, 'FORBIDDEN', 'This page is for the research team only.');
      if (req.method !== 'GET') throw new ApplicationError(405, 'METHOD_NOT_ALLOWED', 'The admin dashboard is read-only.');
      next();
    } catch (error) { next(error); }
  });
  const view = pick => async (req, res, next) => {
    try {
      const d = adminDashboard(await admin.dashboardData());
      res.json({ generatedAt: d.generatedAt, studyForms: d.studyForms, excluded: d.excluded, ...pick(d) });
    } catch (error) { next(error); }
  };
  router.get('/participants', view(d => ({ participants: d.participants })));
  router.get('/misconceptions', view(d => ({ misconceptions: d.misconceptions })));
  router.get('/mastery', view(d => ({ mastery: d.mastery })));
  router.get('/cta', view(d => ({ cta: d.cta })));
  router.get('/summary', view(d => ({ summary: d.summary })));
  router.get('/students/:code', async (req, res, next) => {
    try {
      if (!/^[A-Za-z0-9._-]{1,40}$/.test(req.params.code)) throw new ApplicationError(400, 'INVALID_REQUEST', 'Invalid participant code.');
      const detail = studentDetail(await admin.dashboardData(), req.params.code);
      if (!detail) throw new ApplicationError(404, 'NOT_FOUND', 'No participant with that code.');
      res.json(detail);
    } catch (error) { next(error); }
  });
  return router;
}
