# Chapter 4 results (SYNTHETIC DEMO)

> **SYNTHETIC DATA: 35 invented accounts from scripts/generate-fake-study-data.js (seed chapter4-demo), with an invented questionnaire map. These are not study results and must not be cited.**

Generated 2026-11-24 by `backend/scripts/analyze-study.js` (read-only). Every number is also in the JSON file. Inputs: export, questionnaire, questionnaireMap, pilot, aiRatings.

## 4.1 Respondents and data completeness

|  | n |
| --- | --- |
| Accounts in the export | 35 |
| Test accounts excluded | 2 |
| Participants analysed | 33 |
| Took the 25-item pre-test | 33 |
| Took the 25-item post-test | 32 |
| Pre-test and post-test (paired) | 32 |
| CTA final score (research instrument) | 30 |
| **Complete datasets** (pre-test, post-test, CTA; target 30) | **30** |
| Student questionnaire responses | 30 |

**Attrition** (participants missing an instrument):

| Participant | Missing |
| --- | --- |
| S-06d78109d31e | CTA |
| S-65ee2dd6cc1b | CTA rating incomplete |
| S-f61390544f5a | post-test, CTA |

## 4.2 Normality (Shapiro-Wilk)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 32 | 0.965 | .365 | yes |
| Post-test % | 32 | 0.969 | .476 | yes |
| Gain (post - pre) | 32 | 0.986 | .944 | yes |

## 4.3 Pre-test and post-test

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 32 | 45.88 | 22.76 | 44.00 |
| Post-test | 32 | 63.00 | 20.99 | 62.00 |
| Gain (points) | 32 | 17.13 | 13.90 | 16.00 |

**Test:** paired t-test, chosen because the gains were normally distributed. t(31) = 6.968, p < .001, d = 1.23 (large).

Mean gain 17.13 points, 95% CI [12.11, 22.14].

## 4.4 Normalized gain (Hake)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.316 | medium |
| Mean of individual g (n = 32; 0 excluded with pre = 100%) | 0.352 | medium |

## 4.5 Mastery gain per connective (5 items each)

| Connective | Pre % M (SD) | Post % M (SD) | Gain M (SD) | SW p (gain) | Test | Result | Hake g |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Negation | 51.25 (27.33) | 68.75 (28.26) | 17.50 (28.62) | .020 | Wilcoxon signed-rank | T = 51.5 (T+ = 273.5, T- = 51.5), z = 3.064, p = .002, r = 0.68 | 0.359 (medium) |
| Conjunction | 46.88 (29.89) | 60.00 (25.40) | 13.13 (30.74) | .071 | paired t-test | t(31) = 2.416, p = .022, d = 0.43 (small) | 0.247 (low) |
| Disjunction | 46.25 (29.81) | 68.13 (23.20) | 21.88 (27.53) | .146 | paired t-test | t(31) = 4.496, p < .001, d = 0.79 (medium) | 0.407 (medium) |
| Implication | 44.38 (28.62) | 56.88 (27.41) | 12.50 (29.95) | .038 | Wilcoxon signed-rank | T = 74.5 (T+ = 225.5, T- = 74.5), z = 2.211, p = .027, r = 0.50 | 0.225 (low) |
| Biconditional | 40.63 (30.26) | 61.25 (28.71) | 20.63 (27.11) | .234 | paired t-test | t(31) = 4.303, p < .001, d = 0.76 (medium) | 0.347 (medium) |

Per-connective scores move in steps of 20 points (five items), so ties are common and the Wilcoxon test usually uses the normal approximation.

## 4.6 Reliability of the mastery test (KR-20)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 33 | 25 | 0.858 | good |
| Posttest | 32 | 25 | 0.830 | good |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

## 4.7 Critical Thinking Transfer (CTA)

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 30; mean 70.19%, SD 13.84, median 67.36.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 4 | 13.3 |
| Moderate | 70-84 | 9 | 30.0 |
| Partial | 55-69 | 14 | 46.7 |
| Minimal | below 55 | 3 | 10.0 |

Final scores: 28 mean of two raters, 2 third-rater resolution; 1 submission(s) incomplete; 0 pilot submission(s) excluded.

| Inter-rater reliability (two primary raters) | Value |
| --- | --- |
| Submissions | 30 |
| ICC(2,1) two-way random, absolute agreement, single measures | 0.937 (meets 0.75) |
| ICC(2,k) average measures | 0.968 |

## 4.8 Mastery gain and critical thinking transfer (Objective 5)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.988 | .974 | yes |
| CTA % | 0.912 | .017 | no |

**Spearman rho** = -0.058, p = .762, n = 30. Spearman is used because at least one variable is not normally distributed.

## 4.9 ISO/IEC 25010 questionnaires

### Student respondents (n = 30)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 450 | 4.17 | Agree | Acceptable |
| Usability | 450 | 4.13 | Agree | Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 150 | 4.09 | Agree | Acceptable |
| Functional correctness | 150 | 4.27 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 150 | 4.16 | Agree | Acceptable |
| Learnability | 150 | 4.13 | Agree | Acceptable |
| Operability | 150 | 4.11 | Agree | Acceptable |
| User interface aesthetics | 150 | 4.15 | Agree | Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| A1 | 30 | 4.20 | Agree | Acceptable |
| A2 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A3 | 30 | 4.03 | Agree | Acceptable |
| A4 | 30 | 3.70 | Agree | Acceptable |
| A5 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A6 | 30 | 4.10 | Agree | Acceptable |
| A7 | 30 | 4.33 | Strongly Agree | Highly Acceptable |
| A8 | 30 | 4.33 | Strongly Agree | Highly Acceptable |
| A9 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A10 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A11 | 30 | 3.67 | Agree | Acceptable |
| A12 | 30 | 4.40 | Strongly Agree | Highly Acceptable |
| A13 | 30 | 4.37 | Strongly Agree | Highly Acceptable |
| A14 | 30 | 4.10 | Agree | Acceptable |
| A15 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A16 | 30 | 4.40 | Strongly Agree | Highly Acceptable |
| A17 | 30 | 4.10 | Agree | Acceptable |
| A18 | 30 | 3.60 | Agree | Acceptable |
| A19 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A20 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A21 | 30 | 4.20 | Agree | Acceptable |
| A22 | 30 | 4.10 | Agree | Acceptable |
| A23 | 30 | 4.20 | Agree | Acceptable |
| A24 | 30 | 4.20 | Agree | Acceptable |
| A25 | 30 | 3.83 | Agree | Acceptable |
| A26 | 30 | 4.10 | Agree | Acceptable |
| A27 | 30 | 4.20 | Agree | Acceptable |
| A28 | 30 | 4.20 | Agree | Acceptable |
| A29 | 30 | 4.17 | Agree | Acceptable |
| A30 | 30 | 4.10 | Agree | Acceptable |

### Expert respondents (n = 5)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 75 | 4.17 | Agree | Acceptable |
| Performance Efficiency | 50 | 4.26 | Strongly Agree | Highly Acceptable |
| Usability | 75 | 4.33 | Strongly Agree | Highly Acceptable |
| Security | 50 | 4.46 | Strongly Agree | Highly Acceptable |
| AI Feature Quality | 50 | 4.36 | Strongly Agree | Highly Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 25 | 4.24 | Strongly Agree | Highly Acceptable |
| Functional correctness | 25 | 4.12 | Agree | Acceptable |
| Functional appropriateness | 25 | 4.16 | Agree | Acceptable |
| Time behaviour | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| Resource utilization | 25 | 4.24 | Strongly Agree | Highly Acceptable |
| Learnability | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| Operability | 25 | 4.52 | Strongly Agree | Highly Acceptable |
| User interface aesthetics | 25 | 4.20 | Agree | Acceptable |
| Confidentiality | 25 | 4.60 | Strongly Agree | Highly Acceptable |
| Integrity | 25 | 4.32 | Strongly Agree | Highly Acceptable |
| AI feedback accuracy | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| AI exercise correctness and variety | 25 | 4.44 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| B1 | 5 | 4.20 | Agree | Acceptable |
| B2 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B3 | 5 | 4.20 | Agree | Acceptable |
| B4 | 5 | 4.00 | Agree | Acceptable |
| B5 | 5 | 4.20 | Agree | Acceptable |
| B6 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B7 | 5 | 4.20 | Agree | Acceptable |
| B8 | 5 | 4.20 | Agree | Acceptable |
| B9 | 5 | 4.00 | Agree | Acceptable |
| B10 | 5 | 3.80 | Agree | Acceptable |
| B11 | 5 | 4.20 | Agree | Acceptable |
| B12 | 5 | 4.20 | Agree | Acceptable |
| B13 | 5 | 3.80 | Agree | Acceptable |
| B14 | 5 | 4.20 | Agree | Acceptable |
| B15 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B16 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B17 | 5 | 4.20 | Agree | Acceptable |
| B18 | 5 | 4.00 | Agree | Acceptable |
| B19 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B20 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B21 | 5 | 5.00 | Strongly Agree | Highly Acceptable |
| B22 | 5 | 3.60 | Agree | Acceptable |
| B23 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B24 | 5 | 4.20 | Agree | Acceptable |
| B25 | 5 | 3.80 | Agree | Acceptable |
| B26 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B27 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B28 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B29 | 5 | 4.20 | Agree | Acceptable |
| B30 | 5 | 4.00 | Agree | Acceptable |
| B31 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B32 | 5 | 4.20 | Agree | Acceptable |
| B33 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B34 | 5 | 5.00 | Strongly Agree | Highly Acceptable |
| B35 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B36 | 5 | 4.00 | Agree | Acceptable |
| B37 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B38 | 5 | 4.20 | Agree | Acceptable |
| B39 | 5 | 3.60 | Agree | Acceptable |
| B40 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B41 | 5 | 5.00 | Strongly Agree | Highly Acceptable |
| B42 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B43 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B44 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B45 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B46 | 5 | 4.20 | Agree | Acceptable |
| B47 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B48 | 5 | 3.80 | Agree | Acceptable |
| B49 | 5 | 4.20 | Agree | Acceptable |
| B50 | 5 | 5.00 | Strongly Agree | Highly Acceptable |
| B51 | 5 | 4.00 | Agree | Acceptable |
| B52 | 5 | 4.20 | Agree | Acceptable |
| B53 | 5 | 4.20 | Agree | Acceptable |
| B54 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B55 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B56 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B57 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B58 | 5 | 4.00 | Agree | Acceptable |
| B59 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B60 | 5 | 4.40 | Strongly Agree | Highly Acceptable |

### Reliability (pilot, Cronbach's alpha per dimension)

| Questionnaire | Dimension | Items | Complete responses | Alpha | Interpretation |
| --- | --- | --- | --- | --- | --- |
| Student | Functional Suitability | 15 | 10 | 0.911 | good |
| Student | Usability | 15 | 10 | 0.920 | good |

Alpha uses complete pilot responses only (listwise). 0.70 acceptable, 0.80 good.

## 4.10 AI Output Quality

One rater (the thesis adviser): no kappa. Each criterion and the overall AOQS must reach 4.00.

### Round: pre-deployment (60 AI outputs, 10 fallback explanations for comparison)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 60 | 4.38 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 60 | 4.53 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 60 | 4.32 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 30 | 4.20 | Agree (Acceptable) | yes |
| **AOQS** | 210 | 4.38 | Strongly Agree (Highly Acceptable) | yes |

**Accepted.**

| Fallback explanations (comparison) | Ratings | Mean |
| --- | --- | --- |
| Clarity | 10 | 3.80 |
| Accuracy | 10 | 4.40 |
| Relevance | 10 | 4.00 |

### Round: audit (30 AI outputs)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 30 | 4.10 | Agree (Acceptable) | yes |
| Accuracy | 30 | 4.43 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 30 | 4.43 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 10 | 3.90 | Agree (Acceptable) | no |
| **AOQS** | 100 | 4.28 | Strongly Agree (Highly Acceptable) | yes |

**Not accepted.** Below 4.00: variety.

## 4.11 Diagnostic error log and practice

Total recorded misconception occurrences: 969.

| Misconception | Connective | f | % |
| --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | negation | 73 | 7.5 |
| `NEG_FALSE_NOT_INVERTED` | negation | 75 | 7.7 |
| `AND_ALL_TRUE_REJECTED` | conjunction | 65 | 6.7 |
| `AND_FALSE_OPERAND_ACCEPTED` | conjunction | 77 | 7.9 |
| `OR_TRUE_OPERAND_REJECTED` | disjunction | 81 | 8.4 |
| `OR_ALL_FALSE_ACCEPTED` | disjunction | 60 | 6.2 |
| `IMP_TRUE_CASE_REJECTED` | implication | 129 | 13.3 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | implication | 134 | 13.8 |
| `IFF_MATCH_REJECTED` | biconditional | 134 | 13.8 |
| `IFF_MISMATCH_ACCEPTED` | biconditional | 141 | 14.6 |

| Connective | f | % |
| --- | --- | --- |
| Negation | 148 | 15.3 |
| Conjunction | 142 | 14.7 |
| Disjunction | 141 | 14.6 |
| Implication | 263 | 27.1 |
| Biconditional | 275 | 28.4 |

| Per participant | n | Mean | SD | Median | Min | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Time on task (minutes, reconstructed sessions) | 33 | 164.23 | 11.26 | 162.70 | 142.20 | 193.80 |
| Practice items attempted | 33 | 77.55 | 22.72 | 78.00 | 45.00 | 114.00 |
| Distinct practice exercises | 33 | 51.94 | 16.71 | 50.00 | 30.00 | 88.00 |

Remediation episodes (remediation-v2):

| Misconception | Opened | Resolved | Needs support | Resolution rate | Median attempts to resolve |
| --- | --- | --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | 5 | 4 | 0 | 80.0% | 6.5 |
| `NEG_FALSE_NOT_INVERTED` | 4 | 3 | 1 | 75.0% | 5.0 |
| `AND_ALL_TRUE_REJECTED` | 6 | 4 | 1 | 66.7% | 6.5 |
| `AND_FALSE_OPERAND_ACCEPTED` | 6 | 5 | 0 | 83.3% | 7.0 |
| `OR_TRUE_OPERAND_REJECTED` | 7 | 4 | 2 | 57.1% | 6.5 |
| `OR_ALL_FALSE_ACCEPTED` | 1 | 1 | 0 | 100.0% | 5.0 |
| `IMP_TRUE_CASE_REJECTED` | 19 | 11 | 3 | 57.9% | 5.0 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | 19 | 16 | 3 | 84.2% | 6.0 |
| `IFF_MATCH_REJECTED` | 14 | 10 | 2 | 71.4% | 6.0 |
| `IFF_MISMATCH_ACCEPTED` | 11 | 8 | 1 | 72.7% | 5.5 |

## Method notes

- Shapiro-Wilk: Royston (1995) AS R94, ported from R's `swilk.c`. p >= .05 is treated as normal.
- Pre/post: if the gains are normal, a two-tailed paired t-test with Cohen's d = mean gain / SD of gains (0.20 small, 0.50 medium, 0.80 large). Otherwise a Wilcoxon signed-rank test as in R: zero differences dropped, exact distribution when n < 50 with no ties and no zeros, otherwise the normal approximation with tie and continuity correction. The effect size is the matched-pairs rank-biserial r = (T+ - T-)/(T+ + T-).
- Hake: class-average g from mean pre % and mean post %; individual g excludes pre = 100%. High >= 0.70, medium 0.30-0.69, low < 0.30.
- CTA: final score = mean of the two raters, or the third rater's total where a third rater scored all three tasks. Only adviser- or expert-approved instruments count; pilot submissions are excluded. ICC from the two primary raters.
- Objective 5: Pearson r if both variables pass Shapiro-Wilk, otherwise Spearman rho (t-distribution p, as SciPy).
- Questionnaires: weighted mean = mean of all responses for the item, sub-characteristic or dimension, rounded to 2 decimals, then Table 3-9.
