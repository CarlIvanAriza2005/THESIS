import { parseFormula } from './formula-parser.js';
import { EXERCISE_TEMPLATES, TEMPLATE_VERSION, isPracticeTemplate } from '../../config/exercise-templates.js';
import { TEMPLATE_ANNOTATIONS, ANNOTATION_STATUS } from '../../config/template-annotations.js';

const templates = new Map(EXERCISE_TEMPLATES.map(t => [t.id, t]));
const versionPattern = new RegExp(`^${TEMPLATE_VERSION}:([a-z0-9-]+)$`);

// Explicit association only: the stored exercise version names the template that
// generated it, and the stored formula and connective must still be that
// template's. No similarity matching. Returns null when anything is missing.
// Annotations support explanations only; never use this for grading or mastery.
export function templateAnnotationFor(exercise) {
  const match = typeof exercise?.version === 'string' ? versionPattern.exec(exercise.version) : null;
  // Templates excluded by adviser decision C1 are never linked, even if a row exists.
  const template = match && isPracticeTemplate(match[1]) && templates.get(match[1]);
  const annotation = template && Object.hasOwn(TEMPLATE_ANNOTATIONS, template.id) ? TEMPLATE_ANNOTATIONS[template.id] : null;
  if (!annotation || exercise.targetConnective !== template.connectiveType) return null;
  try {
    if (JSON.stringify(parseFormula(exercise.formula)) !== JSON.stringify(parseFormula(template.formula))) return null;
  } catch { return null; }
  return { templateId: template.id, annotation, annotationStatus: ANNOTATION_STATUS };
}

// The student-facing subset: concept-level teaching text. Omits the
// truthCondition, equivalentTo, misconceivedAs, and expectedViolations fields
// and any answer; the explanation prose may still describe truth conditions.
export function aboutFormulaView(association) {
  const { concept, explanation, computerStudiesExample } = association.annotation;
  return { templateId: association.templateId, annotationStatus: association.annotationStatus,
    concept, explanation, computerStudiesExample };
}
