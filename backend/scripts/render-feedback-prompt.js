import { parseFormula } from '../src/domain/logic/formula-parser.js';
import { assessResponse } from '../src/domain/diagnostics/assess-response.js';
import { buildFeedbackPrompt } from '../src/integrations/ai/prompts/index.js';

const { diagnostic } = assessResponse(parseFormula('p ∧ ¬q'), { p: true, q: true }, {
  finalValue: 'true', intermediateValues: [{ operationPath: '/right', value: 'true' }],
});
const prompt = buildFeedbackPrompt(diagnostic.violations[0]);
console.log(`# Rendered feedback prompt\n\nVersion: ${prompt.version}\n\n## System\n\n${prompt.system}\n\n## User\n\n${prompt.user}`);
