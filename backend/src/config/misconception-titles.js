// Short, neutral Study Plan titles per misconception type. They name the
// concept to review, not what the student believes. PENDING HUMAN REVIEW
// (added 2026-10-21 with remediation-v2). The review card body reuses the
// author-reviewed correction text in reviewed-feedback.js.
export const MISCONCEPTION_TITLES = Object.freeze({
  NEG_TRUE_NOT_INVERTED: 'Negating a true statement',
  NEG_FALSE_NOT_INVERTED: 'Negating a false statement',
  AND_ALL_TRUE_REJECTED: 'When both parts of an AND are true',
  AND_FALSE_OPERAND_ACCEPTED: 'When a part of an AND is false',
  OR_TRUE_OPERAND_REJECTED: 'When at least one part of an OR is true',
  OR_ALL_FALSE_ACCEPTED: 'When both parts of an OR are false',
  IMP_TRUE_CASE_REJECTED: 'When an implication is true',
  IMP_COUNTEREXAMPLE_ACCEPTED: 'When an implication is false',
  IFF_MATCH_REJECTED: 'When both sides of a biconditional match',
  IFF_MISMATCH_ACCEPTED: 'When the sides of a biconditional differ',
});
