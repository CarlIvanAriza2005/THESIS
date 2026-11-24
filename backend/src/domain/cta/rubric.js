export const CTA_CRITERIA = Object.freeze([
 'logicalAccuracy', 'reasoningExplanation', 'connectiveApplication', 'transferToCodeContext',
]);
export function taskTotal(scores) {
 if (!scores || typeof scores !== 'object' || Array.isArray(scores) ||
     Object.keys(scores).length !== 4 || CTA_CRITERIA.some(key => !Number.isInteger(scores[key]) || scores[key] < 1 || scores[key] > 4)) {
  throw new TypeError('Supply all four criterion scores as integers from 1 to 4.');
 }
 return CTA_CRITERIA.reduce((total,key) => total + scores[key], 0);
}
// Rescaled from the rubric floor (12 = 0%) to the maximum (48 = 100%), author decision 2026-11-22.
// Bands use the unrounded value: one integer total, 37 (69.44%), falls in the rubric gap between
// 69 and 70 and is therefore Partial. Shared with the Chapter 4 analysis.
export const ctaPercentage = total => (total - 12) / 36 * 100;
export const ctaBand = percentage => (percentage >= 85 ? 'High Transfer' : percentage >= 70 ? 'Moderate' : percentage >= 55 ? 'Partial' : 'Minimal');
export function summarizeCTA(ratings) {
 if (!Array.isArray(ratings)) throw new TypeError('Ratings must be an array.');
 const types = new Set();
 const totals = ratings.map(({taskType,scores}) => {
  if (![1,2,3].includes(taskType) || types.has(taskType)) throw new TypeError('One rating per task type is required.');
  types.add(taskType); return taskTotal(scores);
 });
 if (types.size !== 3) return {status:'incomplete',ratedTasks:types.size,total:null,percentage:null,classification:null};
 const total=totals.reduce((a,b)=>a+b,0),percentage=ctaPercentage(total);
 const classification=ctaBand(percentage);
 return {status:'complete',ratedTasks:3,total,maximum:48,percentage,classification};
}
