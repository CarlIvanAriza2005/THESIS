import { randomUUID } from 'node:crypto';
import { MockAIProvider } from '../../integrations/ai/providers/mock-provider.js';
import { buildExercisePrompt } from '../../integrations/ai/prompts/index.js';
import { validateExerciseCandidate, EXERCISE_VALIDATION_VERSION } from '../../domain/logic/exercise-candidate-validator.js';
import { MANUAL_EXERCISE_FIXTURES } from '../../config/manual-exercise-fixtures.js';

export function createAIExerciseService({ provider = new MockAIProvider(), createId = randomUUID, exerciseCatalog, timeoutMs = 4500 } = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 4500) throw new TypeError('Invalid generation deadline.');
  return {
    async generate({ connectiveType, difficulty, variantIndex = 0 }) {
      const prompt = buildExercisePrompt({ connectiveType, difficulty });
      const generationId = createId();
      let fallback = null;
      let pending = null;
      let expired = false;
      const failed = reason => ({ pending, result: {
        generationId, validationStatus: 'failed', source: fallback ? 'fallback' : 'unavailable',
        validation: { ruleVersion: EXERCISE_VALIDATION_VERSION, evidence: { reason } },
        exercise: fallback,
      } });
      let timer;
      const deadline = new Promise(resolve => {
        timer = setTimeout(() => { expired = true; resolve(failed('Generation deadline exceeded.')); }, timeoutMs);
      });
      const work = async () => {
        // Level-constrained production generation fails closed without a catalog.
        if (difficulty !== undefined && !exerciseCatalog) return failed('Exercise catalog is required for duplicate checking.');
        const stored = exerciseCatalog ? await exerciseCatalog.listValidated() : [];
        if (expired) return failed('Generation deadline exceeded.');
        for (const exercise of stored) {
          if (exercise.targetConnective !== connectiveType) continue;
          const checked = validateExerciseCandidate({ formula: exercise.formula, variableAssignment: exercise.variableAssignment,
            proposedCorrectValue: exercise.correctValue }, connectiveType, { difficulty });
          if (checked.validationStatus === 'passed' && (exercise.difficultyLevel == null || exercise.difficultyLevel === checked.evidence.actualDifficulty)) {
            fallback = { ...checked.exercise, exerciseId: exercise.id, version: exercise.version,
              targetConnective: connectiveType, difficultyLevel: checked.evidence.actualDifficulty };
            break;
          }
        }
        const candidate = await provider.generateExerciseVariant({ connectiveType, difficulty, prompt, variantIndex });
        if (expired) return failed('Generation deadline exceeded.');
        pending = { generationId, kind: 'exercise', promptVersion: prompt.version,
          validationStatus: 'pending', candidate: structuredClone(candidate) };
        const checked = validateExerciseCandidate(candidate, connectiveType, {
          difficulty, existingExercises: [...stored,
            ...(difficulty === undefined ? [] : MANUAL_EXERCISE_FIXTURES.map(({ formula, assignment }) => ({ formula, variableAssignment: assignment })))],
        });
        return { pending, result: {
          generationId, validationStatus: checked.validationStatus,
          source: checked.exercise ? 'generated' : fallback ? 'fallback' : 'unavailable',
          validation: { ruleVersion: EXERCISE_VALIDATION_VERSION, evidence: checked.evidence },
          exercise: checked.exercise ? { exerciseId: createId(), version: 'ai-candidate-v2', ...checked.exercise,
            targetConnective: connectiveType, difficultyLevel: checked.evidence.actualDifficulty } : fallback,
        } };
      };
      try { return await Promise.race([work().catch(() => failed('Generation or catalog lookup failed.')), deadline]); }
      finally { clearTimeout(timer); }
    },
  };
}
