import {CTA_CRITERIA} from './rubric.js';
export function validateInstrument(input) {
 if (!input || typeof input.id!=='string' || !input.id.trim() || typeof input.rubricVersion!=='string' || !input.rubricVersion.trim() || typeof input.reviewReference!=='string' || !input.reviewReference.trim()) throw new TypeError('Instrument ID, rubric version and a review reference (evidence of the actual review) are required.');
 if (!Array.isArray(input.tasks) || input.tasks.length!==3 || input.tasks.some((task,i)=>task.taskType!==i+1 || typeof task.prompt!=='string' || !task.prompt.trim() || task.prompt.length>20000)) throw new TypeError('Supply ordered authored prompts for task types 1, 2 and 3.');
 if (CTA_CRITERIA.some(key=>!Array.isArray(input.rubricDescriptors?.[key]) || input.rubricDescriptors[key].length!==4 || input.rubricDescriptors[key].some(text=>typeof text!=='string'||!text.trim()))) throw new TypeError('Supply the reviewed four score descriptors for each criterion.');
 return {id:input.id,tasks:input.tasks.map(({taskType,prompt})=>({taskType,prompt})),rubricVersion:input.rubricVersion,rubricDescriptors:input.rubricDescriptors,reviewReference:input.reviewReference};
}
