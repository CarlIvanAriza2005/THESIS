// AI Output Quality Rubric (manuscript 3.8.3 / 3.7.3). In the adopted design (manuscript
// tracked changes, 2026-11-24) the thesis adviser rates each output on a five-point scale;
// the three IT experts answer only the ISO/IEC 25010 questionnaire. Every criterion and the
// overall AI Output Quality Score (AOQS) must reach a mean of 4.00. Interpretation bands are
// Table 3-9. Fleiss' kappa (0.61 or higher read as substantial) is computed only when two or
// more raters take part (score-rating-sample.js --expected-raters N).
export const RUBRIC_VERSION = 'aoqs-rubric-v1';
export const EXPECTED_RATERS = 1;
export const ACCEPTABILITY_THRESHOLD = 4.0;
export const KAPPA_SUBSTANTIAL = 0.61;
export const SCALE = Object.freeze([1, 2, 3, 4, 5]);
export const CRITERIA = Object.freeze(['clarity', 'accuracy', 'relevance', 'variety']);

// Which criteria apply to which kind of output. The manuscript words Clarity, Accuracy
// and Relevance for explanations and Variety for exercises, so explanations are not
// rated on Variety.
export const APPLICABLE = Object.freeze({
  explanation: Object.freeze(['clarity', 'accuracy', 'relevance']),
  exercise: Object.freeze(['clarity', 'accuracy', 'relevance', 'variety']),
});

// Explanation descriptors quote the manuscript. The exercise wording of Clarity,
// Accuracy and Relevance is an adaptation: DRAFT, to be confirmed by the adviser
// before the rating session.
export const DESCRIPTORS = Object.freeze({
  explanation: Object.freeze({
    clarity: 'The explanation is understandable to the target student population.',
    accuracy: 'The explanation correctly identifies the logical error and provides a correct explanation.',
    relevance: 'The explanation is directly related to the specific connective and error type triggered by the rule engine.',
  }),
  exercise: Object.freeze({
    clarity: 'DRAFT: The exercise is understandable to the target student population as written (formula and truth values).',
    accuracy: 'DRAFT: The formula is well formed and the stated correct answer is right for the given truth values.',
    relevance: 'DRAFT: The exercise exercises the stated connective at the stated difficulty level.',
    variety: 'AI-generated exercises differ sufficiently from existing items in the question bank.',
  }),
});
export const EXERCISE_WORDING_STATUS = 'draft-pending-adviser-confirmation';

// Table 3-9, applied to a mean rounded to two decimals (the bands are two-decimal).
const BANDS = Object.freeze([
  [4.21, 'Strongly Agree', 'Highly Acceptable'],
  [3.41, 'Agree', 'Acceptable'],
  [2.61, 'Moderately Agree', 'Moderately Acceptable'],
  [1.81, 'Disagree', 'Slightly Acceptable'],
  [1.0, 'Strongly Disagree', 'Not Acceptable'],
]);
export const round2 = value => (value === null ? null : Math.round((value + Number.EPSILON) * 100) / 100);
export function interpretMean(mean) {
  if (mean === null) return null;
  const m = round2(mean);
  const [, verbal, qualitative] = BANDS.find(([floor]) => m >= floor) ?? BANDS.at(-1);
  return { verbal, qualitative };
}
// Strict on the unrounded mean: 3.999 does not reach 4.00 even though it displays as 4.00.
export const meetsThreshold = mean => mean !== null && mean >= ACCEPTABILITY_THRESHOLD;

// Fleiss (1971). subjects: arrays of ratings (one per rater, values from `categories`),
// every subject rated by the same number of raters. Returns null when undefined:
// fewer than two subjects or raters, or every rating in one category (chance agreement 1).
export function fleissKappa(subjects, categories = SCALE) {
  if (subjects.length < 2) return null;
  const n = subjects[0].length;
  if (n < 2 || subjects.some(s => s.length !== n)) throw new Error('Fleiss kappa needs the same number (2+) of ratings per subject.');
  const N = subjects.length;
  const counts = subjects.map(s => categories.map(c => s.filter(v => v === c).length));
  if (counts.some((row, i) => row.reduce((a, b) => a + b, 0) !== subjects[i].length)) throw new Error('Rating outside the category set.');
  const P = counts.map(row => (row.reduce((sum, c) => sum + c * c, 0) - n) / (n * (n - 1)));
  const Pbar = P.reduce((a, b) => a + b, 0) / N;
  const p = categories.map((_, j) => counts.reduce((sum, row) => sum + row[j], 0) / (N * n));
  const Pe = p.reduce((sum, x) => sum + x * x, 0);
  return Pe === 1 ? null : (Pbar - Pe) / (1 - Pe);
}

// Landis and Koch (1977) labels; the manuscript treats 0.61+ as substantial.
export function interpretKappa(kappa) {
  if (kappa === null) return 'undefined (all ratings in one category or too few subjects)';
  if (kappa < 0) return 'poor';
  if (kappa <= 0.2) return 'slight';
  if (kappa <= 0.4) return 'fair';
  if (kappa <= 0.6) return 'moderate';
  if (kappa <= 0.8) return 'substantial';
  return 'almost perfect';
}
