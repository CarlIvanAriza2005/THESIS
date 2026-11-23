import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula } from '../../src/domain/logic/formula-parser.js';
import { assessResponse } from '../../src/domain/diagnostics/assess-response.js';
import { VIOLATION_IDENTIFIERS } from '../../src/domain/diagnostics/rule-violation-identifier.js';
import { TEST_OVERLAP_EXCLUDED } from '../../src/config/exercise-templates.js';
import { AUTHOR_REVIEWED_FEEDBACK } from '../../src/config/reviewed-feedback.js';
import { selectExplanationCases, buildPacket, seededRandom, shuffled } from '../../src/analysis/rating-sample.js';

const cases = selectExplanationCases({ seed: 'unit' });

test('30 explanation cases, three per misconception, each confirmed by the diagnostic engine', () => {
  assert.equal(cases.length, 30);
  for (const identifier of VIOLATION_IDENTIFIERS) assert.equal(cases.filter(c => c.violationIdentifier === identifier).length, 3);
  assert.equal(new Set(cases.map(c => c.caseId)).size, 30);
  for (const c of cases) {
    const { diagnostic } = assessResponse(parseFormula(c.formula), c.variableAssignment, c.response);
    assert.deepEqual(diagnostic.violations.map(v => v.violationIdentifier), [c.violationIdentifier], c.caseId);
    assert.ok(!TEST_OVERLAP_EXCLUDED.includes(c.templateId), `${c.caseId} uses a C1-excluded template`);
  }
});

test('cases spread across templates, levels and step positions', () => {
  for (const identifier of VIOLATION_IDENTIFIERS) {
    const three = cases.filter(c => c.violationIdentifier === identifier);
    assert.equal(new Set(three.map(c => c.templateId)).size, 3, identifier);
  }
  assert.deepEqual([...new Set(cases.map(c => c.level))].sort(), [1, 2, 3]);
  assert.deepEqual([...new Set(cases.map(c => c.position))].sort(), ['final', 'intermediate']);
});

test('the same seed rebuilds the same sample; another seed differs', () => {
  assert.deepEqual(selectExplanationCases({ seed: 'unit' }), cases);
  assert.notDeepEqual(selectExplanationCases({ seed: 'other' }).map(c => c.templateId + JSON.stringify(c.variableAssignment)),
    cases.map(c => c.templateId + JSON.stringify(c.variableAssignment)));
  const r1 = seededRandom('s'), r2 = seededRandom('s');
  assert.deepEqual(shuffled([1, 2, 3, 4, 5], r1), shuffled([1, 2, 3, 4, 5], r2));
});

const exercises = ['negation', 'conjunction', 'disjunction', 'implication', 'biconditional'].flatMap(connective =>
  Array.from({ length: 6 }, (_, i) => ({ id: `${connective}-${i}`, formula: `p${i}`, variableAssignment: { p: true },
    correctValue: true, connective, level: 2 + (i % 2) })));
const generated = cases.map(c => ({ caseId: c.caseId, explanation: `Fake AI explanation for ${c.caseId}.` }));
const packet = buildPacket({ sampleId: 'unit', seed: 'unit', cases, generated, exercises, comparison: {},
  model: 'fake', promptVersion: 'feedback-prompt-v4', generatedAt: '2026-11-24T00:00:00Z' });

test('the packet holds 40 blinded explanations and 30 exercises; only the key reveals sources', () => {
  const items = Object.entries(packet.key.items);
  assert.equal(items.filter(([id]) => id.startsWith('F')).length, 40);
  assert.equal(items.filter(([id]) => id.startsWith('X')).length, 30);
  assert.equal(items.filter(([, s]) => s.source === 'fallback').length, 10);
  assert.equal(items.filter(([, s]) => s.kind === 'explanation' && s.source === 'ai').length, 30);
  for (const text of Object.values(AUTHOR_REVIEWED_FEEDBACK)) assert.ok(packet.markdown.includes(text));
  assert.ok(!/fallback|pre-written|AI-generated explanation|source:/i.test(packet.markdown.split('## Part 1')[1].split('## Part 2')[0]),
    'explanation section must not reveal the source');
  assert.match(packet.key.note, /Do not give this file to raters/);
  assert.equal(packet.key.exerciseWordingStatus, 'draft-pending-adviser-confirmation');
});

test('the rating sheet has one row per item, with variety NA for explanations', () => {
  const rows = packet.csv.trim().split('\n');
  assert.equal(rows[0], 'rater,item,clarity,accuracy,relevance,variety');
  assert.equal(rows.length, 71);
  assert.ok(rows.filter(r => /^,F\d\d,/.test(r)).every(r => r.endsWith(',NA')));
  assert.ok(rows.filter(r => /^,X\d\d,/.test(r)).every(r => r.endsWith(',')));
});

test('a packet is refused if any case lacks an explanation', () => {
  assert.throws(() => buildPacket({ sampleId: 'u', seed: 'u', cases, generated: generated.slice(1), exercises, comparison: {} }), /Every case/);
});
