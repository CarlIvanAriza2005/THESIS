import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taskTotal,summarizeCTA,CTA_CRITERIA} from '../../src/domain/cta/rubric.js';
const scores=n=>Object.fromEntries(CTA_CRITERIA.map(key=>[key,n]));
test('CTA validates four human ratings, without inventing missing scores',()=>{
 assert.equal(taskTotal(scores(4)),16);
 for(const value of [0,5,1.5,'4',null])assert.throws(()=>taskTotal({...scores(3),logicalAccuracy:value}));
 assert.throws(()=>taskTotal({...scores(3),extra:1}));
 assert.equal(summarizeCTA([{taskType:1,scores:scores(4)}]).total,null);
 assert.throws(()=>summarizeCTA([{taskType:1,scores:scores(4)},{taskType:1,scores:scores(4)}]));
});
test('CTA all possible integer totals classify at thesis thresholds',()=>{
 for(let total=12;total<=48;total++){
  let extra=total-12;
  const ratings=[1,2,3].map(taskType=>({taskType,scores:Object.fromEntries(CTA_CRITERIA.map(key=>{const add=Math.min(3,extra);extra-=add;return [key,1+add];}))}));
  const summary=summarizeCTA(ratings);assert.equal(summary.total,total);assert.equal(summary.percentage,(total-12)/36*100);
  assert.equal(summary.classification,total>=43?'High Transfer':total>=38?'Moderate':total>=32?'Partial':'Minimal');
  if(total===12)assert.equal(summary.percentage,0);
  if(total===48)assert.equal(summary.percentage,100);
 }
});
