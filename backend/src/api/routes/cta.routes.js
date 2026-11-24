import {Router} from 'express';
// The ordered-choice CTA (author decision 2026-11-25): start, answer one question at a time
// (earlier answers locked), submit; scored automatically. The rater routes are gone.
export function createCTARouter(repo){const r=Router();const handle=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(e){next(e);}};
 r.get('/student/:posttestId',handle(async(req,res)=>res.json(await repo.studentView(req.auth.studentId,req.params.posttestId))));
 r.post('/attempts',handle(async(req,res)=>res.status(201).json(await repo.start(req.auth.studentId,req.body))));
 r.post('/attempts/:id/answers',handle(async(req,res)=>res.status(201).json(await repo.answer(req.auth.studentId,req.params.id,req.body))));
 r.post('/attempts/:id/submit',handle(async(req,res)=>res.json(await repo.submit(req.auth.studentId,req.params.id))));
 return r;}
