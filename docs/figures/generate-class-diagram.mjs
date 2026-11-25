// Generates the class-diagram sources in docs/figures/ (2026-11-25):
//   class-diagram-overview.dot   the 5 layers as UML packages with their classes (names only) and the
//                                dependencies between classes
//   class-diagram-detail-1.dot   API and services: classes with key methods (appendix)
//   class-diagram-detail-2.dot   AI: classes with key methods (appendix)
//   class-diagram-detail-3.dot   Rule engine, Logic, CTA scoring: classes with key methods (appendix)
// The detailed version is split in three so that it prints legibly (see README.md); a class from
// another part that a class here uses appears as a dashed name-only box.
//   node docs/figures/generate-class-diagram.mjs   (from the repo root; then render, see README.md)
// Read-only for the app. Each class names its source file; the script imports every file and stops
// if a listed method does not exist (exported function, factory-service method, or class method).
// Dependencies are the imports and calls in the code (noted beside each edge below).
import { writeFileSync } from 'node:fs';

const src = new URL('../../backend/src/', import.meta.url);
const load = file => import(new URL(file, src));
const FONT = 14;   // one size for all text

// kind: how the methods are found. exports: exported functions; factory: methods of the object a
// create* function returns (built here with stubs); class: prototype methods; values: exports.
const CLASSES = [
  { id: 'ExpressApp', layer: 'api', stereo: 'component', file: 'app.js', kind: 'exports', methods: ['createApp'],
    attributes: ['consent gate (requireAccepted)', 'practice lock, active-test guard', 'routes under /api/v1'] },
  { id: 'ResearchConsentService', layer: 'api', stereo: 'service', file: 'application/services/research-consent.service.js', kind: 'factory', factory: 'createResearchConsentService', args: () => [], methods: ['status', 'accept', 'requireAccepted'] },
  { id: 'AssessmentService', layer: 'api', stereo: 'service', file: 'application/services/assessment.service.js', kind: 'factory', factory: 'createAssessmentService', args: () => [{ exerciseReader: {}, attempts: {} }], methods: ['submit', 'retrieve'] },
  { id: 'TestAssessmentService', layer: 'api', stereo: 'service', file: 'application/services/test-assessment.service.js', kind: 'factory', factory: 'createTestAssessmentService', args: () => [{}], methods: ['start', 'read', 'submit', 'results'] },
  { id: 'AIFeedbackService', layer: 'ai', stereo: 'service', file: 'application/services/ai-feedback.service.js', kind: 'factory', factory: 'createAIFeedbackService', args: () => [{}], methods: ['explainAttempt'],
    attributes: ['provider: AIProvider', 'fallback: reviewed explanation'] },
  { id: 'AIExerciseService', layer: 'ai', stereo: 'service', file: 'application/services/ai-exercise.service.js', kind: 'factory', factory: 'createAIExerciseService', args: () => [{}], methods: ['generate'],
    attributes: ['provider: AIProvider', 'candidates go to the validator'] },
  { id: 'ReviewedFeedback', layer: 'ai', stereo: 'config', file: 'config/reviewed-feedback.js', kind: 'values', values: ['reviewedFeedback', 'FALLBACK_VERSION'] },
  { id: 'AIProvider', layer: 'ai', stereo: 'interface', file: 'integrations/ai/providers/provider.js', kind: 'class', exportName: 'AIProvider', methods: ['generateFeedbackExplanation', 'generateExerciseVariant'] },
  { id: 'OpenAIProvider', layer: 'ai', file: 'integrations/ai/providers/openai-provider.js', kind: 'class', exportName: 'OpenAIProvider', methods: ['generateFeedbackExplanation', 'generateExerciseVariant'], nameOnly: true },
  { id: 'MockAIProvider', layer: 'ai', file: 'integrations/ai/providers/mock-provider.js', kind: 'class', exportName: 'MockAIProvider', methods: ['generateFeedbackExplanation', 'generateExerciseVariant'], nameOnly: true },
  { id: 'ExerciseCandidateValidator', layer: 'ai', stereo: 'module', file: 'domain/logic/exercise-candidate-validator.js', kind: 'exports', methods: ['validateExerciseCandidate'] },
  { id: 'Diagnosis', layer: 'rules', stereo: 'module', file: 'domain/diagnostics/', kind: 'exports', methods: ['assessResponse', 'parseResponse', 'detectErrorPatterns', 'identifyRuleViolation'],
    sources: { assessResponse: 'domain/diagnostics/assess-response.js', parseResponse: 'domain/diagnostics/response-parser.js',
      detectErrorPatterns: 'domain/diagnostics/error-pattern-detector.js', identifyRuleViolation: 'domain/diagnostics/rule-violation-identifier.js' } },
  { id: 'DifficultyClassifier', layer: 'rules', stereo: 'module', file: 'domain/rule-engine/difficulty-classifier.js', kind: 'exports', methods: ['classifyDifficulty'] },
  { id: 'MasteryRules', layer: 'rules', stereo: 'module', file: 'domain/rule-engine/mastery-rules.js', kind: 'exports', methods: ['evaluateMastery'] },
  { id: 'RemediationRules', layer: 'rules', stereo: 'module', file: 'domain/rule-engine/remediation-rules.js', kind: 'exports', methods: ['selectRemediationProfile', 'selectRemediation'] },
  { id: 'TruthEvaluator', layer: 'logic', stereo: 'module', file: 'domain/logic/truth-evaluator.js', kind: 'exports', methods: ['evaluateFormula', 'evaluateConnective'] },
  { id: 'FormulaParser', layer: 'logic', stereo: 'module', file: 'domain/logic/formula-parser.js', kind: 'exports', methods: ['parseFormula'] },
  { id: 'CTARepository', layer: 'cta', stereo: 'repository', file: 'persistence/cta-repository.js', kind: 'factory', factory: 'createCTARepository', args: () => [{}], methods: ['studentView', 'start', 'answer', 'submit'] },
  { id: 'OrderedChoice', layer: 'cta', stereo: 'module', file: 'domain/cta/ordered-choice.js', kind: 'exports', methods: ['shuffleOptions', 'studentView', 'scoreAnswers'] },
  { id: 'CTARubric', layer: 'cta', stereo: 'module', file: 'domain/cta/rubric.js', kind: 'exports', methods: ['taskTotal', 'summarizeCTA', 'ctaPercentage', 'ctaBand'] },
];
const LAYERS = [['api', 'API and services'], ['ai', 'AI'], ['rules', 'Rule engine'], ['logic', 'Logic'], ['cta', 'CTA scoring']];
// from -> to: "uses" (an import or call in from's file); realizes: implements the interface.
const USES = [
  ['ExpressApp', 'ResearchConsentService'], ['ExpressApp', 'AssessmentService'], ['ExpressApp', 'TestAssessmentService'],   // app.js, test.routes.js
  ['ExpressApp', 'AIFeedbackService'], ['ExpressApp', 'CTARepository'],                                                      // app.js routes, server.js wiring
  ['AssessmentService', 'FormulaParser'], ['AssessmentService', 'TruthEvaluator'], ['AssessmentService', 'Diagnosis'],
  ['AssessmentService', 'DifficultyClassifier'], ['AssessmentService', 'MasteryRules'], ['AssessmentService', 'RemediationRules'],
  ['TestAssessmentService', 'FormulaParser'], ['TestAssessmentService', 'TruthEvaluator'], ['TestAssessmentService', 'Diagnosis'],
  ['Diagnosis', 'TruthEvaluator'],
  ['AIFeedbackService', 'AssessmentService'], ['AIFeedbackService', 'AIProvider'], ['AIFeedbackService', 'ReviewedFeedback'],
  ['AIExerciseService', 'AIProvider'], ['AIExerciseService', 'ExerciseCandidateValidator'],
  ['ExerciseCandidateValidator', 'FormulaParser'], ['ExerciseCandidateValidator', 'TruthEvaluator'], ['ExerciseCandidateValidator', 'DifficultyClassifier'],
  ['CTARepository', 'OrderedChoice'], ['OrderedChoice', 'CTARubric'],
];
const REALIZES = [['OpenAIProvider', 'AIProvider'], ['MockAIProvider', 'AIProvider']];
// The two detailed figures: their layers and their rows, top to bottom (portrait, legible at 6.5 in).
const DETAILS = [
  { file: 'class-diagram-detail-1', layers: ['api'], rows: [
    ['ExpressApp', 'ResearchConsentService'],
    ['AssessmentService', 'TestAssessmentService', 'AIFeedbackService', 'CTARepository'],
    ['Diagnosis', 'MasteryRules', 'RemediationRules'],
    ['DifficultyClassifier', 'FormulaParser', 'TruthEvaluator'],
  ] },
  { file: 'class-diagram-detail-2', layers: ['ai'], rows: [
    ['AIFeedbackService', 'AIExerciseService', 'AssessmentService'],
    ['ReviewedFeedback', 'AIProvider', 'ExerciseCandidateValidator'],
    ['OpenAIProvider', 'MockAIProvider', 'DifficultyClassifier'],
    ['FormulaParser', 'TruthEvaluator'],
  ] },
  { file: 'class-diagram-detail-3', layers: ['rules', 'logic', 'cta'], rows: [
    ['Diagnosis', 'RemediationRules', 'CTARepository'],
    ['MasteryRules', 'DifficultyClassifier', 'OrderedChoice'],
    ['TruthEvaluator', 'FormulaParser', 'CTARubric'],
  ] },
];
// Overview rows, top to bottom, so the packages stack instead of standing side by side.
// (Package frames cannot overlap, so a row shared by two packages puts them side by side: only AI and
// CTA scoring share rows.)
const OVERVIEW_ROWS = [
  ['ExpressApp', 'ResearchConsentService'],
  ['AssessmentService', 'TestAssessmentService'],
  ['AIFeedbackService', 'AIExerciseService', 'CTARepository'],
  ['ReviewedFeedback', 'AIProvider', 'OrderedChoice'],
  ['OpenAIProvider', 'MockAIProvider', 'ExerciseCandidateValidator', 'CTARubric'],
  ['Diagnosis', 'MasteryRules', 'RemediationRules', 'DifficultyClassifier'],
  ['FormulaParser', 'TruthEvaluator'],
];
const OVERVIEW_PULL = [['AssessmentService', 'AIFeedbackService'], ['TestAssessmentService', 'CTARepository'],
  ['MockAIProvider', 'Diagnosis'], ['CTARubric', 'MasteryRules'], ['Diagnosis', 'FormulaParser'], ['RemediationRules', 'TruthEvaluator']];

// Check every class against the code.
for (const c of CLASSES) {
  if (c.kind === 'values') { const m = await load(c.file); for (const v of c.values) if (!(v in m)) throw new Error(`${c.file}: no export ${v}`); continue; }
  if (c.kind === 'exports') {
    for (const name of c.methods) { const m = await load(c.sources?.[name] ?? c.file); if (typeof m[name] !== 'function') throw new Error(`${c.sources?.[name] ?? c.file}: no function ${name}`); }
  } else if (c.kind === 'factory') {
    const m = await load(c.file); const object = m[c.factory](...c.args());
    for (const name of c.methods) if (typeof object[name] !== 'function') throw new Error(`${c.file}: ${c.factory}() has no method ${name}`);
  } else if (c.kind === 'class') {
    const m = await load(c.file); const proto = m[c.exportName]?.prototype;
    for (const name of c.methods) if (typeof proto?.[name] !== 'function') throw new Error(`${c.file}: ${c.exportName} has no method ${name}`);
  }
}
const byId = Object.fromEntries(CLASSES.map(c => [c.id, c]));
for (const [a, b] of [...USES, ...REALIZES]) if (!byId[a] || !byId[b]) throw new Error(`Unknown class in edge ${a} -> ${b}`);
if (OVERVIEW_ROWS.flat().length !== CLASSES.length || OVERVIEW_ROWS.flat().some(id => !byId[id])) throw new Error('Every class must be in exactly one overview row.');
for (const d of DETAILS) {
  const own = CLASSES.filter(c => d.layers.includes(c.layer)).map(c => c.id);
  const shown = d.rows.flat();
  for (const id of own) if (!shown.includes(id)) throw new Error(`${d.file}: ${id} is missing.`);
  for (const id of shown) if (!byId[id]) throw new Error(`${d.file}: unknown ${id}.`);
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TABLE = 'BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3" COLOR="black"';
const fileName = c => (c.file.endsWith('/') ? c.file : c.file.split('/').pop());
const fullBox = c => {
  // A plain module is labelled with its layer (Rule engine, Logic, CTA scoring, AI).
  const stereo = c.stereo === 'module' ? Object.fromEntries(LAYERS)[c.layer] : c.stereo;
  const head = `${stereo ? `«${esc(stereo)}»<BR/>` : ''}<B>${c.id}</B><BR/><I>${esc(fileName(c))}</I>`;
  const attrs = c.attributes ?? c.values ?? [];
  const ops = c.nameOnly ? [] : (c.methods ?? []).map(m => `+ ${m}()`);
  const section = lines => `<TR><TD ALIGN="LEFT" BORDER="1" SIDES="T" BALIGN="LEFT">${lines.map(esc).join('<BR/>')}</TD></TR>`;
  return `  ${c.id} [label=<<TABLE ${TABLE}><TR><TD>${head}</TD></TR>${attrs.length ? section(attrs) : ''}${ops.length ? section(ops) : ''}</TABLE>>];`;
};
const layerTitle = Object.fromEntries(LAYERS);
const otherBox = c => `  ${c.id} [label=<<B>${c.id}</B><BR/><I>(${esc(layerTitle[c.layer])})</I>>, shape=box, style=dashed, margin="0.1,0.05"];`;
const nameBox = c => `  ${c.id} [label=<<B>${c.id}</B>>, shape=box, margin="0.1,0.05"];`;
const uses = ([a, b]) => `  ${a} -> ${b} [style=dashed, arrowhead=vee];`;
const realizes = ([a, b]) => `  ${a} -> ${b} [style=dashed, arrowhead=onormal, arrowsize=1.3];`;
const header = (name, extra) => `// Generated by docs/figures/generate-class-diagram.mjs (every class and method checked against the code). Do not edit by hand.
// Dependency (uses): dashed line, open arrowhead. Realization (implements the interface): dashed line, hollow triangle.
digraph ${name} {
  graph [rankdir=TB, bgcolor="white", fontname="Arial", fontsize=${FONT}, splines=spline, pad=0.15, newrank=true${extra}];
  node [shape=plain, fontname="Arial", fontsize=${FONT}, fontcolor="black", color="black"];
  edge [color="black", penwidth=1.2, arrowsize=0.9];`;
const written = [];
const write = (file, dot) => { writeFileSync(new URL(`${file}.dot`, import.meta.url), dot); written.push(`${file}.dot`); };

// Overview: the layers as packages (dashed frames), class names only. Dependencies inside a package
// are drawn class to class; between packages, one arrow per pair of packages (UML package dependency)
// stands for the class dependencies between them, which the detailed figures draw one by one.
const layerIndex = Object.fromEntries(LAYERS.map(([key], i) => [key, i]));
const samePackage = ([a, b]) => byId[a].layer === byId[b].layer;
const packagePairs = new Map();
for (const [a, b] of USES) if (!samePackage([a, b])) {
  const key = `${byId[a].layer}->${byId[b].layer}`;
  if (!packagePairs.has(key)) packagePairs.set(key, { from: a, to: b, count: 0 });
  packagePairs.get(key).count++;
}
const packageEdge = ({ from, to, count }) => `  ${from} -> ${to} [style=dashed, arrowhead=vee, penwidth=1.6, ltail=cluster_${layerIndex[byId[from].layer]}, lhead=cluster_${layerIndex[byId[to].layer]}]; // ${count} class dependencies`;
write('class-diagram-overview', `${header('class_overview', ', nodesep=0.25, ranksep=0.85, compound=true')}
${LAYERS.map(([key, title], i) => `  subgraph cluster_${i} {\n    label=<<B>${esc(title)}</B>>; labeljust="l"; style="dashed"; color="black"; margin=10;\n${CLASSES.filter(c => c.layer === key).map(c => `  ${nameBox(c)}`).join('\n')}\n  }`).join('\n')}
${OVERVIEW_ROWS.map(r => `  { rank=same; ${r.join('; ')}; }`).join('\n')}
  // Invisible links keep the rows apart (layout only).
${OVERVIEW_ROWS.slice(1).map((r, i) => `  ${OVERVIEW_ROWS[i][0]} -> ${r[0]} [style=invis];`).join('\n')}
  // Weighted invisible links pull each package under the one above (layout only).
${OVERVIEW_PULL.map(([a, b]) => `  ${a} -> ${b} [style=invis, weight=12];`).join('\n')}
  // Inside a package: class to class.
${USES.filter(samePackage).map(uses).join('\n')}
${REALIZES.map(realizes).join('\n')}
  // Between packages: one dependency per pair of packages.
${[...packagePairs.values()].map(packageEdge).join('\n')}
}
`);
// Detailed parts: own classes in full; classes they use from the other part as dashed name-only boxes.
for (const d of DETAILS) {
  const own = new Set(CLASSES.filter(c => d.layers.includes(c.layer)).map(c => c.id));
  const shown = new Set(d.rows.flat());
  for (const [a, b] of USES) if (own.has(a) && !shown.has(b)) throw new Error(`${d.file}: ${a} uses ${b}, which is not shown.`);
  const edges = [...USES.filter(([a, b]) => own.has(a) && shown.has(b)).map(uses), ...REALIZES.filter(([a]) => own.has(a)).map(realizes)];
  write(d.file, `${header(d.file.replace(/-/g, '_'), ', nodesep=0.3, ranksep=0.5')}
${d.rows.flat().map(id => (own.has(id) ? fullBox(byId[id]) : otherBox(byId[id]))).join('\n')}
${d.rows.map(r => `  { rank=same; ${r.join('; ')}; }`).join('\n')}
  // Invisible links keep the rows apart (layout only).
${d.rows.slice(1).map((r, i) => `  ${d.rows[i][0]} -> ${r[0]} [style=invis];`).join('\n')}
${edges.join('\n')}
}
`);
}
console.log(`Wrote ${written.join(', ')}: ${CLASSES.length} classes in ${LAYERS.length} layers, ${USES.length} dependencies, ${REALIZES.length} realizations; all methods found in the code.`);
