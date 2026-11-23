import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redactResult, responseFileText, isC1Rejection, REDACTION_NOTE } from '../../src/analysis/batch-output-redaction.js';

// A rejected candidate as the batch records it before redaction (formula and answer included).
const rejected = (code, overlap) => ({
  label: 'conjunction-L3-1', connectiveType: 'conjunction', difficulty: 3, stored: false,
  candidate: { formula: 'c∧(b↔a)', variableAssignment: { a: true, b: false, c: true }, proposedCorrectValue: false },
  reason: 'Candidate formula is logically equivalent to a formal test item formula (decision C1).', reasonCode: code,
  evidence: { formulaParsed: true, assignmentComplete: true, computedCorrectValue: false, answerMatches: true, connectiveMatches: true,
    actualDifficulty: 3, canonicalFormula: '(c ∧ (b ↔ a))', structure: '(v1 ∧ (v2 ↔ v3))', code, reason: 'Candidate formula is logically equivalent (decision C1).',
    testOverlap: overlap },
});
const overlap = { kind: 'test-formula', relation: 'equivalent', setId: 'pretest-v2', position: 12, source: 'config/test-items-v2.js' };

test('a C1 rejection keeps reason and the colliding set/position, and drops formula, truth values and answer', () => {
  for (const [code, kind] of [['test-formula', 'test-formula'], ['exact-test-item', 'exact-test-item']]) {
    const out = redactResult(rejected(code, { ...overlap, kind }));
    assert.equal(out.redacted, REDACTION_NOTE);
    assert.deepEqual([out.label, out.connectiveType, out.difficulty, out.stored, out.reasonCode], ['conjunction-L3-1', 'conjunction', 3, false, code]);
    assert.deepEqual(out.evidence.testOverlap, { ...overlap, kind });
    assert.match(out.evidence.reason, /decision C1/);
    const text = JSON.stringify(out);
    for (const leaked of ['c∧(b↔a)', 'variableAssignment', 'proposedCorrectValue', 'computedCorrectValue', 'canonicalFormula', 'structure', 'answerMatches', '"a":', 'candidate']) {
      assert.equal(text.includes(leaked), false, `${leaked} must not survive redaction`);
    }
  }
});

test('the raw response file is replaced by a stub for C1 rejections only', () => {
  const raw = JSON.stringify({ choices: [{ message: { content: '{"formula":"c∧(b↔a)","variableAssignment":{"a":true},"proposedCorrectValue":false}' } }] });
  const stub = responseFileText(rejected('test-formula', overlap), raw);
  assert.equal(stub.includes('c∧(b↔a)') || stub.includes('proposedCorrectValue'), false);
  assert.deepEqual(JSON.parse(stub), { redacted: REDACTION_NOTE, reasonCode: 'test-formula', testOverlap: overlap });
  const wrongConnective = { ...rejected('wrong-connective', undefined), reasonCode: 'wrong-connective' };
  assert.equal(responseFileText(wrongConnective, raw), raw);
});

test('stored items and other rejections are recorded unchanged', () => {
  const wrongLevel = rejected('wrong-level', undefined);
  assert.equal(redactResult(wrongLevel), wrongLevel);
  const stored = { label: 'x', stored: true, candidate: { formula: 'p∧(q∨r)' }, exerciseId: 'id' };
  assert.equal(redactResult(stored), stored);
  assert.equal(isC1Rejection({ stored: true, reasonCode: 'test-formula' }), false);
  assert.equal(isC1Rejection({ stored: false, evidence: { code: 'exact-test-item' } }), true);
});
