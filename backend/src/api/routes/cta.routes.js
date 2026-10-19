import {Router} from 'express';
export function createCTARouter(repo){const r=Router();const handle=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(e){next(e);}};
 r.get('/student/:posttestId',handle(async(req,res)=>res.json(await repo.studentView(req.auth.studentId,req.params.posttestId))));
 r.post('/submissions',handle(async(req,res)=>res.status(201).json(await repo.submit(req.auth.studentId,req.body))));
 r.get('/research/submissions',handle(async(req,res)=>res.json(await repo.queue(req.auth.studentId))));
 r.get('/research/submissions/:id',handle(async(req,res)=>res.json(await repo.detail(req.auth.studentId,req.params.id))));
 r.post('/research/responses/:id/ratings',handle(async(req,res)=>res.status(201).json(await repo.rate(req.auth.studentId,req.params.id,req.body))));return r;}
