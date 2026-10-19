// Drafted with AI assistance; reviewed and approved by the thesis author.
// No separate IT expert review is claimed.
export const FALLBACK_VERSION = 'feedback-fallback-author-reviewed-v1';
export const FALLBACK_APPROVED = true;
export const FALLBACK_REVIEW = Object.freeze({ status: 'author-reviewed', draftedWithAIAssistance: true, approvedBy: 'thesis-author', expertReviewed: false });
export const AUTHOR_REVIEWED_FEEDBACK = Object.freeze({
  NEG_TRUE_NOT_INVERTED: 'You kept a true operand true, but negation makes it false. Read the negation symbol as an instruction to reverse the value, then give this step another try.',
  NEG_FALSE_NOT_INVERTED: 'You kept a false operand false, but negation makes it true. Reverse the value when you see the negation symbol; you can use that check on your next attempt.',
  AND_ALL_TRUE_REJECTED: 'You marked the conjunction false even though both operands are true. AND requires both conditions to hold, so the result is true. Check each operand before choosing your answer.',
  AND_FALSE_OPERAND_ACCEPTED: 'You marked the conjunction true, but at least one operand is false. AND needs both operands to be true, so this result is false. Try checking each condition separately.',
  OR_TRUE_OPERAND_REJECTED: 'You marked the disjunction false, but at least one operand is true. Inclusive OR needs only one true operand, so the result is true. That gives you a useful check.',
  OR_ALL_FALSE_ACCEPTED: 'You marked the disjunction true when both operands are false. Neither condition holds, so inclusive OR gives false. Look for at least one true operand before accepting a disjunction.',
  IMP_COUNTEREXAMPLE_ACCEPTED: 'You marked the implication true, but its antecedent is true and its consequent is false. This is the one case where implication is false. Check that pair on your retry.',
  IMP_TRUE_CASE_REJECTED: 'You marked the implication false, but these operand values make it true. Implication fails only with a true antecedent and a false consequent. Compare this case with that exception.',
  IFF_MATCH_REJECTED: 'You marked the biconditional false, but its operands have matching truth values, so the result is true. Both false counts as a match too. Focus on whether the values agree.',
  IFF_MISMATCH_ACCEPTED: 'You marked the biconditional true, but its operands have different truth values. A biconditional requires a match, so the result is false. Compare the two values side by side.',
});
export const reviewedFeedback = FALLBACK_APPROVED ? AUTHOR_REVIEWED_FEEDBACK : Object.freeze({});
