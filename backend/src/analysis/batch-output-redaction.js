// AI batch output must never record a formal test item with its answer. A candidate the
// storage check rejected under decision C1 (an exact test item, or a test formula with any
// truth values) is written to report.json and its .response.json without the formula, the
// truth values or the proposed answer. What stays: the label and cell, the reason code and
// text, and which test set and position it collided with.
export const C1_REASON_CODES = Object.freeze(['exact-test-item', 'test-formula']);
export const REDACTION_NOTE = 'Candidate withheld: it matched a formal test item (decision C1). Its formula, truth values and proposed answer are not recorded.';

export const isC1Rejection = result => !result?.stored && C1_REASON_CODES.includes(result?.reasonCode ?? result?.evidence?.code);

const overlapOnly = overlap => (overlap ? { kind: overlap.kind, relation: overlap.relation, setId: overlap.setId ?? null,
  position: overlap.position ?? null, source: overlap.source ?? null } : null);

// The report entry for one attempt, redacted when it is a C1 rejection.
export function redactResult(result) {
  if (!isC1Rejection(result)) return result;
  const evidence = result.evidence ?? {};
  return { label: result.label, connectiveType: result.connectiveType, difficulty: result.difficulty, stored: false,
    reason: result.reason, reasonCode: result.reasonCode ?? evidence.code, redacted: REDACTION_NOTE,
    evidence: { code: evidence.code ?? result.reasonCode, reason: evidence.reason ?? result.reason, testOverlap: overlapOnly(evidence.testOverlap) } };
}

// The text to keep as <label>.response.json: the raw provider response, or for a C1
// rejection a stub that says why it was withheld.
export function responseFileText(result, raw) {
  if (!isC1Rejection(result)) return raw;
  return JSON.stringify({ redacted: REDACTION_NOTE, reasonCode: result.reasonCode ?? result.evidence?.code,
    testOverlap: overlapOnly(result.evidence?.testOverlap) }, null, 2);
}
