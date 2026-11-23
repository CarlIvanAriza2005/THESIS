// Formula structures for deterministic template generation. Each template states
// its target (root) connective and intended level; the generator re-verifies
// both through the parser and difficulty classifier and never trusts this list.
// Answers are always computed by the truth evaluator, never stored here.
//
// source:
//   author-reviewed      structure appears in docs/author-exercises-28/input.json
//                        (author-reviewed, not expert-reviewed)
//   author-approved      Level 1 repeated-variable binary forms approved by the
//                        author on 2026-10-19
//   engineering-proposed added for structural diversity; adviser-approved, as
//                        reported by the author on 2026-10-21
//   remediation-proposed Level 2 forms added 2026-10-21 so focused remediation
//                        practice exists after decision C1 (the test items occupy
//                        9 of the 10 two-variable meanings). Each simplifies to one
//                        variable. Adviser-approved, as reported by the author on 2026-11-23. See
//                        docs/remediation-supply-report.md.
export const TEMPLATE_VERSION = 'template-v1';

// Adviser decision C1 (reported by the author 2026-10-21): templates identical or
// logically equivalent to a formal pre-test/post-test item are excluded from
// practice. They stay listed below for the record; population never generates
// them and template-association.js never links them. See docs/test-overlap-report.md.
export const TEST_OVERLAP_EXCLUDED = Object.freeze([
  'neg-2b', 'neg-2d', 'and-2a', 'and-2b', 'and-2c', 'or-2a', 'or-2b', 'or-2c', 'or-2d',
  'imp-2a', 'imp-2b', 'imp-2c', 'imp-2d', 'iff-2a', 'iff-2b', 'iff-2c', 'iff-2d',
]);
export const PRACTICE_EXCLUSION_REASON = 'Excluded from practice: overlaps a formal test item (adviser decision C1, 2026-10-21).';
export const isPracticeTemplate = id => !TEST_OVERLAP_EXCLUDED.includes(id);

const t = (id, connectiveType, difficulty, formula, source) => Object.freeze({ id, connectiveType, difficulty, formula, source });

export const EXERCISE_TEMPLATES = Object.freeze([
  t('neg-1a', 'negation', 1, '¬p', 'author-reviewed'),
  t('neg-2a', 'negation', 2, '¬¬p', 'author-reviewed'),
  t('neg-2b', 'negation', 2, '¬(p∧q)', 'author-reviewed'),
  t('neg-2c', 'negation', 2, '¬(p∨q)', 'engineering-proposed'),
  t('neg-2d', 'negation', 2, '¬(p→q)', 'engineering-proposed'),
  t('neg-2e', 'negation', 2, '¬¬¬p', 'engineering-proposed'),
  t('neg-3a', 'negation', 3, '¬(p∧q∧r)', 'author-reviewed'),
  t('neg-3b', 'negation', 3, '¬¬¬¬p', 'author-reviewed'),
  t('neg-3c', 'negation', 3, '¬(p∨q∨r)', 'engineering-proposed'),
  t('neg-3d', 'negation', 3, '¬(p→(q∧r))', 'engineering-proposed'),

  t('and-1a', 'conjunction', 1, 'p∧p', 'author-approved'),
  t('and-2a', 'conjunction', 2, 'p∧q', 'author-reviewed'),
  t('and-2b', 'conjunction', 2, 'p∧¬q', 'author-reviewed'),
  t('and-2c', 'conjunction', 2, '¬p∧q', 'engineering-proposed'),
  t('and-2d', 'conjunction', 2, '¬p∧¬q', 'engineering-proposed'),
  t('and-2e', 'conjunction', 2, '(p∨q)∧p', 'remediation-proposed'),
  t('and-3a', 'conjunction', 3, 'p∧q∧r', 'author-reviewed'),
  t('and-3b', 'conjunction', 3, '(p∨q)∧r', 'engineering-proposed'),
  t('and-3c', 'conjunction', 3, 'p∧(q→r)', 'engineering-proposed'),

  t('or-1a', 'disjunction', 1, 'p∨p', 'author-approved'),
  t('or-2a', 'disjunction', 2, 'p∨q', 'author-reviewed'),
  t('or-2b', 'disjunction', 2, 'p∨¬q', 'author-reviewed'),
  t('or-2c', 'disjunction', 2, '¬p∨q', 'engineering-proposed'),
  t('or-2d', 'disjunction', 2, '¬p∨¬q', 'engineering-proposed'),
  t('or-2e', 'disjunction', 2, '(p∧q)∨p', 'remediation-proposed'),
  t('or-3a', 'disjunction', 3, 'p∨q∨r', 'author-reviewed'),
  t('or-3b', 'disjunction', 3, '(p∧q)∨r', 'engineering-proposed'),
  t('or-3c', 'disjunction', 3, 'p∨(q→r)', 'engineering-proposed'),

  t('imp-1a', 'implication', 1, 'p→p', 'author-approved'),
  t('imp-2a', 'implication', 2, 'p→q', 'author-reviewed'),
  t('imp-2b', 'implication', 2, '¬p→q', 'author-reviewed'),
  t('imp-2c', 'implication', 2, 'p→¬q', 'engineering-proposed'),
  t('imp-2d', 'implication', 2, '¬p→¬q', 'engineering-proposed'),
  t('imp-2e', 'implication', 2, '(p→q)→p', 'remediation-proposed'),
  t('imp-2f', 'implication', 2, 'p→¬p', 'remediation-proposed'),
  t('imp-3a', 'implication', 3, 'p→(q∧r)', 'author-reviewed'),
  t('imp-3b', 'implication', 3, '(p∧q)→r', 'author-reviewed'),
  t('imp-3c', 'implication', 3, 'p→(q∨r)', 'engineering-proposed'),
  t('imp-3d', 'implication', 3, '(p∨q)→r', 'engineering-proposed'),

  t('iff-1a', 'biconditional', 1, 'p↔p', 'author-approved'),
  t('iff-2a', 'biconditional', 2, 'p↔q', 'author-reviewed'),
  t('iff-2b', 'biconditional', 2, '¬p↔q', 'author-reviewed'),
  t('iff-2c', 'biconditional', 2, 'p↔¬q', 'engineering-proposed'),
  t('iff-2d', 'biconditional', 2, '¬p↔¬q', 'engineering-proposed'),
  t('iff-2e', 'biconditional', 2, '(p↔q)↔p', 'remediation-proposed'),
  t('iff-3a', 'biconditional', 3, 'p↔(q∧r)', 'author-reviewed'),
  t('iff-3b', 'biconditional', 3, '(p∨q)↔r', 'author-reviewed'),
  t('iff-3c', 'biconditional', 3, '(p∧q)↔r', 'engineering-proposed'),
  t('iff-3d', 'biconditional', 3, 'p↔(q∨r)', 'engineering-proposed'),
]);
