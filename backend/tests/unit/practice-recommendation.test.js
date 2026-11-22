import test from 'node:test';
import assert from 'node:assert/strict';
import { createPracticeRecommendationService, loadRemediationTargeting } from '../../src/application/services/practice-recommendation.service.js';
import { selectRemediation, selectRemediationProfile } from '../../src/domain/rule-engine/remediation-rules.js';
import { evaluateMastery } from '../../src/domain/rule-engine/mastery-rules.js';

const ex = (n, templateId, formula, overrides = {}) => ({ id: `50000000-0000-4000-8000-00000000000${n}`, version: `template-v1:${templateId}`,
  formula, targetConnective: 'negation', difficultyLevel: 2, ...overrides });
const catalog = [
  ex(1, 'neg-2c', '¬(p∨q)'), ex(2, 'neg-2c', '¬(p∨q)'), ex(3, 'neg-2d', '¬(p→q)'), ex(4, 'neg-2e', '¬¬¬p'),  // neg-2d: excluded (C1)
  ex(5, 'neg-2b', '¬(p∧q)'),                                                // author template: no annotation
  ex(6, 'neg-2c', '¬(p∨q)', { version: 'v1' }),                             // same formula, not a template exercise
  ex(7, 'neg-3c', '¬(p∨q∨r)', { difficultyLevel: 3 }),                       // other level
  ex(8, 'or-2c', '¬p∨q', { targetConnective: 'disjunction' }),               // other connective
];
const persistent = { type: 'persistent-misconception', version: 'profile-v1',
  evidence: { windowSize: 5, occurrences: { NEG_TRUE_NOT_INVERTED: 3 }, previouslyMastered: false, repeatedViolations: ['NEG_TRUE_NOT_INVERTED'] } };
const attempt = (overrides = {}) => ({ attemptId: 'a1', exerciseId: catalog[0].id, targetConnective: 'negation', currentDifficulty: 2,
  remediation: { action: 'assign-practice', practiceCount: { min: 2, max: 3 }, profile: persistent }, ...overrides });
const service = (record = attempt(), list = catalog, enabled = true) => createPracticeRecommendationService({ enabled,
  assessmentService: { async retrieve({ studentId }) { if (studentId !== 's1') throw Object.assign(new Error('nf'), { status: 404 }); return record; } },
  exerciseCatalog: { async listValidated() { return structuredClone(list); } } });
const recommend = (s, studentId = 's1') => s.recommend({ attemptId: 'a1', studentId });

test('targeting is off by default and only an explicit "on" enables it', async () => {
  assert.equal(loadRemediationTargeting({}), false);
  assert.equal(loadRemediationTargeting({ REMEDIATION_TARGETING: 'off' }), false);
  assert.equal(loadRemediationTargeting({ REMEDIATION_TARGETING: ' on ' }), true);
  for (const bad of ['true', '1', 'ON', 'yes']) assert.throws(() => loadRemediationTargeting({ REMEDIATION_TARGETING: bad }));
  let touched = false;
  const off = createPracticeRecommendationService({ assessmentService: { async retrieve() { touched = true; } },
    exerciseCatalog: { async listValidated() { touched = true; } } });
  assert.deepEqual(await recommend(off), { status: 'disabled', exercises: [] });
  assert.equal(touched, false);
});

test('a repeated violation selects matching annotated exercises at the same connective and level', async () => {
  const result = await recommend(service());
  assert.equal(result.status, 'targeted');
  assert.equal(result.version, 'targeting-v1');
  // Excludes the attempted exercise, interleaves templates, caps at practiceCount.max.
  // neg-2d overlaps a formal test item (decision C1) and is never suggested, even though its row is in the catalog.
  assert.deepEqual(result.exercises.map(e => [e.templateId, e.exerciseId.at(-1)]), [['neg-2c', '2'], ['neg-2e', '4']]);
  assert.ok(result.exercises.every(e => e.targetConnective === 'negation' && e.difficultyLevel === 2));
  assert.deepEqual(Object.keys(result.exercises[0]).sort(), ['difficultyLevel', 'exerciseId', 'targetConnective', 'templateId']);
  assert.deepEqual(await recommend(service()), result);  // deterministic
});

test('only templates whose documented reasoning error produces the repeated violation match', async () => {
  const falseCase = attempt({ remediation: { ...attempt().remediation,
    profile: { ...persistent, evidence: { ...persistent.evidence, repeatedViolations: ['NEG_FALSE_NOT_INVERTED'] } } } });
  // Of the annotated negation Level 2 templates, only neg-2e lists NEG_FALSE_NOT_INVERTED.
  assert.deepEqual((await recommend(service(falseCase))).exercises.map(e => e.templateId), ['neg-2e']);
});

test('insufficient history, unknown codes, non-violation results, and no matches fall back', async () => {
  const cases = [
    [attempt({ remediation: { ...attempt().remediation, profile: { ...persistent, type: 'introductory' } } }), 'insufficient-repeated-evidence'],
    [attempt({ remediation: { ...attempt().remediation, profile: null } }), 'insufficient-repeated-evidence'],
    [attempt({ remediation: { action: 'no-action', profile: null } }), 'no-violation-pathway'],
    [attempt({ remediation: { action: 'advance', profile: null } }), 'no-violation-pathway'],
    [attempt({ remediation: undefined }), 'no-violation-pathway'],
    [attempt({ remediation: { ...attempt().remediation, profile: { ...persistent, evidence: { ...persistent.evidence, repeatedViolations: ['BOGUS_CODE'] } } } }), 'no-known-violation'],
    [attempt({ currentDifficulty: 1 }), 'no-matching-exercises'],          // annotated templates are Level 2-3 only
    [attempt({ targetConnective: 'biconditional' }), 'no-matching-exercises'],
  ];
  for (const [record, reason] of cases) {
    const result = await recommend(service(record));
    assert.equal(result.status, 'fallback', reason);
    assert.equal(result.reason, reason);
    assert.deepEqual(result.exercises, []);
  }
  assert.equal((await recommend(service(attempt(), []))).reason, 'no-matching-exercises');
});

test('suggestions use only the requesting student\'s own attempt', async () => {
  await assert.rejects(recommend(service(), 'someone-else'), e => e.status === 404);
});

test('the rule leaves pathway, profile, and mastery decisions untouched', () => {
  // The service reads stored decisions; recomputing them gives identical results.
  const request = { result: { isCorrect: false, violations: [{ violationIdentifier: 'NEG_TRUE_NOT_INVERTED' }] },
    targetConnective: 'negation', currentDifficulty: 2, consecutiveFailures: 1, isRetry: false };
  assert.deepEqual(selectRemediation(request).practiceCount, { min: 2, max: 3 });
  const history = [{ isCorrect: false, violationIdentifiers: ['NEG_TRUE_NOT_INVERTED'] }];
  assert.equal(selectRemediationProfile({ action: 'assign-practice', violations: request.result.violations, history, previouslyMastered: false }).type, 'introductory');
  assert.equal(evaluateMastery([]).version, 'mastery-v2');
});
