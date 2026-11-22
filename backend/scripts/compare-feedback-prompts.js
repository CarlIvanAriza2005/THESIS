// Compares feedback-prompt-v4 and feedback-prompt-v5 for representative
// annotated templates. Default: renders prompts locally, with no network calls.
//   node scripts/compare-feedback-prompts.js            # prompts and sizes only
//   node --env-file=.env scripts/compare-feedback-prompts.js --live
// --live makes 2 paid gpt-5-mini requests per case (6 total) with OPENAI_API_KEY.
import { parseFormula } from '../src/domain/logic/formula-parser.js';
import { evaluateFormula } from '../src/domain/logic/truth-evaluator.js';
import { assessResponse } from '../src/domain/diagnostics/assess-response.js';
import { buildFeedbackPrompt } from '../src/integrations/ai/prompts/index.js';
import { buildFeedbackPromptV5, annotationContextFor } from '../src/integrations/ai/prompts/feedback-v5.js';
import { templateAnnotationFor } from '../src/domain/logic/template-association.js';
import { EXERCISE_TEMPLATES } from '../src/config/exercise-templates.js';
import { OpenAIProvider } from '../src/integrations/ai/providers/openai-provider.js';
import { countFeedbackWords } from '../src/integrations/ai/feedback-word-count.js';

const live = process.argv.includes('--live');
const unknown = process.argv.slice(2).filter(arg => arg !== '--live');
if (unknown.length) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
// One case per misconception family: inverse error, De Morgan, and grouping.
const cases = [['imp-2d', { p: false, q: true }], ['neg-2c', { p: true, q: false }], ['and-3b', { p: true, q: false, r: false }]];
const provider = live ? new OpenAIProvider() : null;
for (const [templateId, variableAssignment] of cases) {
  const template = EXERCISE_TEMPLATES.find(t => t.id === templateId);
  const ast = parseFormula(template.formula);
  const evaluation = evaluateFormula(ast, variableAssignment);
  // The student answers every step correctly but the final step wrongly.
  const intermediateValues = Object.entries(evaluation.nodes).filter(([path, node]) => path !== '/' && node.type !== 'variable')
    .map(([operationPath, node]) => ({ operationPath, value: String(node.value) }));
  const { diagnostic } = assessResponse(ast, variableAssignment, { finalValue: String(!evaluation.correctValue), intermediateValues });
  const violation = diagnostic.violations[0];
  const context = annotationContextFor(templateAnnotationFor({ version: `template-v1:${templateId}`, formula: template.formula,
    targetConnective: template.connectiveType }), violation);
  const prompts = { v4: buildFeedbackPrompt(violation), v5: buildFeedbackPromptV5(violation, context) };
  console.log(`\n=== ${templateId} ${template.formula} ${JSON.stringify(variableAssignment)} ${violation.violationIdentifier}`);
  for (const [name, prompt] of Object.entries(prompts)) {
    console.log(`${name}: ${prompt.version}, ${prompt.system.length + prompt.user.length} characters`);
    if (!live) continue;
    try {
      const { explanation } = await provider.generateFeedbackExplanation({ violation, prompt });
      console.log(`  (${countFeedbackWords(explanation)} words) ${explanation}`);
    } catch (error) { console.log(`  failed: ${error.code ?? 'error'}`); }
  }
  if (!live) console.log(`v5 reference material:\n${prompts.v5.user.split('Reference material (general, not about this student):\n')[1]}`);
}
