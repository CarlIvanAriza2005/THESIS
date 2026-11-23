import { Router } from 'express';
import { createTestAssessmentService } from '../../application/services/test-assessment.service.js';
export function createTestRouter(repository) {
  const router=Router(),service=createTestAssessmentService(repository);
  const handle=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(error){next(error);}};
  router.get('/sets',handle(async(req,res)=>{
    const testSets=await repository.list(req.auth.studentId),all=await repository.list();
    // posttestLocked tells the page why no post-test is listed yet.
    res.json({testSets,posttestLocked:all.some(s=>s.kind==='posttest')&&!testSets.some(s=>s.kind==='posttest')});
  }));
  router.get('/active',handle(async(req,res)=>res.json({sessionId:await repository.active(req.auth.studentId)})));
  router.post('/sessions',handle(async(req,res)=>res.status(200).json(await service.start(req.body,req.auth.studentId))));
  router.get('/sessions/:id',handle(async(req,res)=>res.json(await service.read(req.params.id,req.auth.studentId))));
  router.post('/sessions/:id/submit',handle(async(req,res)=>res.json(await service.submit(req.params.id,req.auth.studentId,req.body))));
  router.get('/sessions/:id/results',handle(async(req,res)=>res.json(await service.results(req.params.id,req.auth.studentId))));
  return router;
}
