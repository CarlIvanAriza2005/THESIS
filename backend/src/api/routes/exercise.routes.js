import { Router } from 'express';
import { parseFormula } from '../../domain/logic/formula-parser.js';
import { classifyDifficulty } from '../../domain/rule-engine/difficulty-classifier.js';
import { CONNECTIVES } from '../../domain/logic/formula.js';
import { readFormulaInEnglish, readStepInEnglish } from '../../domain/logic/english-reading.js';
import { ApplicationError } from '../../application/errors.js';
import { templateAnnotationFor, aboutFormulaView } from '../../domain/logic/template-association.js';
import { selectFocusedPractice } from '../../domain/logic/focused-practice.js';
import { violationOperation } from '../../domain/logic/pretest-focus.js';
import { lessonCards, LESSON_CARDS_STATUS, LESSON_CARDS_VERSION } from '../../content/lesson-cards.js';
import { practiceDemo } from '../../content/practice-demo.js';

const operators = { conjunction: '\\land', disjunction: '\\lor', implication: '\\rightarrow', biconditional: '\\leftrightarrow' };
function tex(node) {
  if (node.type === 'variable') return `\\mathrm{${node.name.replaceAll('_', '\\_')}}`;
  if (node.type === 'negation') return `\\neg ${tex(node.operand)}`;
  return `\\left(${tex(node.left)} ${operators[node.type]} ${tex(node.right)}\\right)`;
}
export function exerciseView(exercise) {
  const ast = parseFormula(exercise.formula);
  const intermediateSteps = [];
  function visit(node, path) {
    if (node.type === 'variable') return;
    for (const edge of node.type === 'negation' ? ['operand'] : ['left', 'right']) visit(node[edge], `${path === '/' ? '' : path}/${edge}`);
    if (path !== '/') intermediateSteps.push({ operationPath: path, formulaTex: tex(node), english: readStepInEnglish(node) });
  }
  visit(ast, '/');
  return { exerciseId: exercise.id, version: exercise.version, formulaTex: tex(ast), english: readFormulaInEnglish(ast),
    variableAssignment: exercise.variableAssignment, targetConnective: exercise.targetConnective,
    difficultyLevel: classifyDifficulty(ast).level, intermediateSteps };
}
export function createExerciseRouter({ exerciseReader, exerciseCatalog, feedbackService, assessmentService, practiceRecommendations,
  aboutFormulaEnabled = false }) {
  const router = Router();
  router.get('/exercises', async (_req, res, next) => {
    try {
      const rows = await exerciseCatalog.listValidated();
      res.json({ exercises: rows.filter(e => CONNECTIVES.includes(e.targetConnective)).map(exerciseView) });
    } catch (error) { next(error); }
  });
  // "Practice this" from Where to focus: practice exercises for one operation that can reveal the
  // pre-test's detected mistake (selectFocusedPractice, the remediation-v2 exposure rule, from
  // Level 1 up). Suggestions only: the full library stays open. Behind the practice lock.
  // Practice-only lesson cards (they state truth rules): served only here, behind the practice lock.
  // The guided first exercise (demo): answers included, so behind the lock; nothing is recorded.
  router.get('/exercises/demo', (_req, res) => res.json(practiceDemo(exerciseView)));
  router.get('/exercises/lessons', (_req, res) => res.json({ version: LESSON_CARDS_VERSION, status: LESSON_CARDS_STATUS, cards: lessonCards() }));
  router.get('/exercises/focus', async (req, res, next) => {
    try {
      const { operation, mistake } = req.query;
      if (!CONNECTIVES.includes(operation)) throw new ApplicationError(400, 'INVALID_REQUEST', 'operation must be a logic operation.');
      if (mistake !== undefined && violationOperation(mistake) !== operation) throw new ApplicationError(400, 'INVALID_REQUEST', 'mistake must belong to the operation.');
      if (!mistake) return res.json({ operation, mistake: null, exercises: [] });
      const catalog = (await exerciseCatalog.listValidated()).filter(e => e.targetConnective === operation);
      const picked = selectFocusedPractice({ violationIdentifier: mistake, currentDifficulty: 1, catalog });
      res.json({ operation, mistake, exercises: picked.exercises.map(e => ({ exerciseId: e.exerciseId, difficultyLevel: e.difficultyLevel })) });
    } catch (error) { next(error); }
  });
  router.get('/exercises/:exerciseId', async (req, res, next) => {
    try {
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.params.exerciseId)) throw new ApplicationError(404, 'EXERCISE_NOT_FOUND', 'Exercise not found.');
      const exercise = await exerciseReader.findById(req.params.exerciseId);
      if (!exercise || !CONNECTIVES.includes(exercise.targetConnective)) throw new ApplicationError(404, 'EXERCISE_NOT_FOUND', 'Exercise not found.');
      res.json(exerciseView(exercise));
    } catch (error) { next(error); }
  });
  // Offered only for the student's own scored attempt, so a blank or unparseable
  // submission can't unlock it as a pre-answer hint. Exact reserved test items are
  // invisible to exerciseReader; renamed equivalents are not (see docs).
  router.get('/attempts/:attemptId/about-formula', async (req, res, next) => {
    // Default off (ABOUT_FORMULA_NOTE): no reads and no annotation content.
    if (!aboutFormulaEnabled) return res.json({ status: 'disabled', about: null });
    try {
      const attempt = await assessmentService.retrieve({ attemptId: req.params.attemptId, studentId: req.auth.studentId });
      if (attempt.responseStatus !== 'evaluated' || typeof attempt.isCorrect !== 'boolean') {
        return res.json({ attemptId: attempt.attemptId, status: 'requires-scored-attempt', about: null });
      }
      const exercise = await exerciseReader.findById(attempt.exerciseId);
      const association = exercise ? templateAnnotationFor(exercise) : null;
      res.json(association ? { attemptId: attempt.attemptId, status: 'available', about: aboutFormulaView(association) }
        : { attemptId: attempt.attemptId, status: 'not-applicable', about: null });
    } catch (error) { next(error); }
  });
  // Feature-flagged suggestions (default off); see practice-recommendation.service.js.
  router.get('/attempts/:attemptId/practice-recommendations', async (req, res, next) => {
    try { res.json(await practiceRecommendations.recommend({ attemptId: req.params.attemptId, studentId: req.auth.studentId })); }
    catch (error) { next(error); }
  });
  router.post('/attempts/:attemptId/explanation', async (req, res, next) => {
    try {
      if (req.body && Object.keys(req.body).length) throw new ApplicationError(400, 'INVALID_REQUEST', 'No explanation input is accepted.');
      await feedbackService.explainAttempt({ attemptId: req.params.attemptId, studentId: req.auth.studentId, deliver: result => { res.json(result); } });
    } catch (error) { next(error); }
  });
  return router;
}
