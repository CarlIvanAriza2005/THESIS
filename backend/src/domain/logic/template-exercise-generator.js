import { parseFormula } from './formula-parser.js';
import { CONNECTIVES } from './formula.js';
import { evaluateFormula } from './truth-evaluator.js';
import { validateExerciseCandidate } from './exercise-candidate-validator.js';
import { DIFFICULTY_BANDS } from '../../config/policy-constants.js';
import { EXERCISE_TEMPLATES, TEMPLATE_VERSION } from '../../config/exercise-templates.js';

function variablesInOrder(node, names = []) {
  if (node.type === 'variable') { if (!names.includes(node.name)) names.push(node.name); }
  else if (node.type === 'negation') variablesInOrder(node.operand, names);
  else { variablesInOrder(node.left, names); variablesInOrder(node.right, names); }
  return names;
}

// Every assignment in a fixed order: all true first, all false last.
function assignments(names) {
  return Array.from({ length: 2 ** names.length }, (_, mask) =>
    Object.fromEntries(names.map((name, i) => [name, !((mask >> (names.length - 1 - i)) & 1)])));
}

// Deterministic exercises for exactly the requested connective and level. Each
// answer comes from the truth evaluator and is re-checked by the shared
// validator. Structures are interleaved so a prefix covers every structure
// before repeating assignment variants. Never substitutes another level.
export function generateTemplateExercises({ connectiveType, difficulty, templates = EXERCISE_TEMPLATES, existingExercises = [] }) {
  if (!CONNECTIVES.includes(connectiveType) || !Number.isInteger(difficulty) || !Object.hasOwn(DIFFICULTY_BANDS, difficulty)) {
    throw new TypeError('Template generation requires a supported connective and Level 1, 2, or 3.');
  }
  const requested = templates.filter(t => t.connectiveType === connectiveType && t.difficulty === difficulty);
  const rejectedTemplates = [];
  const skippedItems = [];
  const queues = [];
  const templateStructures = new Set();
  for (const template of requested) {
    let ast;
    try { ast = parseFormula(template.formula); }
    catch { rejectedTemplates.push({ templateId: template.id, reason: 'Formula could not be parsed.' }); continue; }
    const names = variablesInOrder(ast);
    const candidates = assignments(names).map(variableAssignment => ({ formula: template.formula, variableAssignment,
      proposedCorrectValue: evaluateFormula(ast, variableAssignment).correctValue }));
    // Connective and level are properties of the structure: check once, without catalog state.
    const probe = validateExerciseCandidate(candidates[0], connectiveType, { difficulty });
    if (probe.validationStatus !== 'passed') { rejectedTemplates.push({ templateId: template.id, reason: probe.evidence.reason }); continue; }
    if (templateStructures.has(probe.evidence.structure)) {
      rejectedTemplates.push({ templateId: template.id, reason: 'Template repeats another template structure.' });
      continue;
    }
    templateStructures.add(probe.evidence.structure);
    queues.push({ template, candidates });
  }
  // Distinct template structures and assignments cannot collide with each other,
  // so each template is checked against existing items only, then interleaved.
  const accepted = queues.map(({ template, candidates }) => candidates.flatMap(candidate => {
    const checked = validateExerciseCandidate(candidate, connectiveType, { difficulty, existingExercises });
    if (checked.validationStatus !== 'passed') {
      skippedItems.push({ templateId: template.id, variableAssignment: candidate.variableAssignment, reason: checked.evidence.reason });
      return [];
    }
    return [{ templateId: template.id, source: template.source, ...checked.exercise,
      targetConnective: connectiveType, difficultyLevel: checked.evidence.actualDifficulty,
      structure: checked.evidence.structure, assignmentVariant: checked.evidence.assignmentVariant }];
  }));
  const exercises = [];
  const emitted = new Set();
  for (let round = 0; accepted.some(list => round < list.length); round++) {
    for (const list of accepted) {
      const item = list[round];
      if (!item) continue;
      // A variant of a catalog structure or of an item emitted earlier in this batch.
      exercises.push({ ...item, assignmentVariant: item.assignmentVariant || emitted.has(item.structure) });
      emitted.add(item.structure);
    }
  }
  const structureCount = new Set(exercises.map(e => e.structure)).size;
  const base = { connectiveType, difficulty, templateVersion: TEMPLATE_VERSION, templateCount: queues.length,
    structureCount, exercises, rejectedTemplates, skippedItems };
  if (exercises.length) return { status: 'available', ...base };
  return { status: 'unavailable', ...base, reason: requested.length
    ? `No new template exercises remain for ${connectiveType} Level ${difficulty}.`
    : `No approved templates exist for ${connectiveType} Level ${difficulty}.` };
}

// Availability per connective and level before catalog state is applied.
export function summarizeTemplateCoverage(templates = EXERCISE_TEMPLATES) {
  return CONNECTIVES.flatMap(connectiveType => Object.keys(DIFFICULTY_BANDS).map(Number).map(difficulty => {
    const result = generateTemplateExercises({ connectiveType, difficulty, templates });
    const sources = [...new Set(result.exercises.map(e => e.source))].sort();
    return { connectiveType, difficulty, status: result.status, templates: result.templateCount,
      structures: result.structureCount, items: result.exercises.length,
      trueAnswers: result.exercises.filter(e => e.correctValue).length,
      falseAnswers: result.exercises.filter(e => !e.correctValue).length, sources,
      rejectedTemplates: result.rejectedTemplates.length };
  }));
}
