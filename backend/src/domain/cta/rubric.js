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
export function summarizeCTA(ratings) {
 if (!Array.isArray(ratings)) throw new TypeError('Ratings must be an array.');
 const types = new Set();
 const totals = ratings.map(({taskType,scores}) => {
  if (![1,2,3].includes(taskType) || types.has(taskType)) throw new TypeError('One rating per task type is required.');
  types.add(taskType); return taskTotal(scores);
 });
 if (types.size !== 3) return {status:'incomplete',ratedTasks:types.size,total:null,percentage:null,classification:null};
 // Rescaled from the rubric floor (12), author decision 2026-11-22. Bands unchanged.
 const total=totals.reduce((a,b)=>a+b,0),percentage=(total-12)/36*100;
 // Scaled from the rubric floor (12 = 0%) to the maximum (48 = 100%). One integer
 // total, 37 (69.44%), falls in the rubric gap between 69 and 70; classification
 // uses the unrounded value, so it is Partial.
 const classification=percentage>=85?'High Transfer':percentage>=70?'Moderate':percentage>=55?'Partial':'Minimal';
 return {status:'complete',ratedTasks:3,total,maximum:48,percentage,classification};
}
