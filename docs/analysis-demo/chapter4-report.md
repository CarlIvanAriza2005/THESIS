# Chapter 4 results (SYNTHETIC DEMO)

> **SYNTHETIC DATA: 35 invented accounts from scripts/generate-fake-study-data.js (seed chapter4-demo), with an invented questionnaire map. These are not study results and must not be cited.**

Generated 2026-11-24 by `backend/scripts/analyze-study.js` (read-only). Every number is also in the JSON file. Inputs: export, questionnaire, questionnaireMap, pilot, aiRatings.

## 4.1 Respondents and data completeness

|  | n |
| --- | --- |
| Accounts in the export | 35 |
| Test accounts excluded | 2 |
| Participants analysed | 33 |
| Took the pre-test (pretest-v3, 15 items) | 33 |
| Took the post-test (posttest-v3, 15 items) | 32 |
| Pre-test and post-test (paired) | 32 |
| CTA final score (research instrument) | 30 |
| **Complete datasets** (pre-test, post-test, CTA; target 30) | **30** |
| Student questionnaire responses | 30 |

**Attrition** (participants missing an instrument):

| Participant | Missing |
| --- | --- |
| S-1447d41fe55f | post-test, CTA |
| S-562c3b1aea82 | CTA rating incomplete |
| S-c4c087202482 | CTA |

## 4.2 Normality (Shapiro-Wilk)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 32 | 0.972 | .552 | yes |
| Post-test % | 32 | 0.957 | .233 | yes |
| Gain (post - pre) | 32 | 0.973 | .576 | yes |

## 4.3 Pre-test and post-test

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 32 | 45.42 | 20.28 | 46.67 |
| Post-test | 32 | 61.25 | 24.15 | 63.33 |
| Gain (points) | 32 | 15.83 | 17.90 | 13.33 |

**Test:** paired t-test, chosen because the gains were normally distributed. t(31) = 5.004, p < .001, d = 0.88 (large).

Mean gain 15.83 points, 95% CI [9.38, 22.29].

## 4.4 Normalized gain (Hake)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.290 | low |
| Mean of individual g (n = 32; 0 excluded with pre = 100%) | 0.320 | medium |

## 4.5 Mastery gain per connective (3 items each; descriptive)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 3 | 54.17 (34.65) | 59.37 (33.58) | 5.21 (37.01) | 0.114 (low) |
| Conjunction | 3 | 46.88 (26.59) | 61.46 (33.98) | 14.58 (40.55) | 0.275 (low) |
| Disjunction | 3 | 39.58 (29.86) | 61.46 (37.01) | 21.88 (36.52) | 0.362 (medium) |
| Implication | 3 | 47.92 (28.00) | 60.42 (27.35) | 12.50 (29.02) | 0.240 (low) |
| Biconditional | 3 | 38.54 (30.66) | 63.54 (33.18) | 25.00 (35.92) | 0.407 (medium) |

Descriptive only: with 3 items per connective, scores move in steps of 33.3 points, too coarse for per-connective significance tests.

## 4.6 Reliability of the mastery test (KR-20)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 33 | 15 | 0.654 | below 0.70 |
| Posttest | 32 | 15 | 0.783 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

## 4.7 Critical Thinking Transfer (CTA)

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 30; mean 64.35%, SD 17.72, median 64.58.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 4 | 13.3 |
| Moderate | 70-84 | 5 | 16.7 |
| Partial | 55-69 | 13 | 43.3 |
| Minimal | below 55 | 8 | 26.7 |

Final scores: 28 mean of two raters, 2 third-rater resolution; 1 submission(s) incomplete; 0 pilot submission(s) excluded.

| Inter-rater reliability (two primary raters) | Value |
| --- | --- |
| Submissions | 30 |
| ICC(2,1) two-way random, absolute agreement, single measures | 0.978 (meets 0.75) |
| ICC(2,k) average measures | 0.989 |

## 4.8 Mastery gain and critical thinking transfer (Objective 5)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.974 | .648 | yes |
| CTA % | 0.954 | .211 | yes |

**Pearson r** = 0.434, p = .017, n = 30.

## 4.9 ISO/IEC 25010 questionnaires

### Student respondents (n = 30)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 450 | 4.22 | Strongly Agree | Highly Acceptable |
| Usability | 450 | 4.20 | Agree | Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 150 | 4.21 | Strongly Agree | Highly Acceptable |
| Functional correctness | 150 | 4.32 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 150 | 4.12 | Agree | Acceptable |
| Learnability | 150 | 4.11 | Agree | Acceptable |
| Operability | 150 | 4.19 | Agree | Acceptable |
| User interface aesthetics | 150 | 4.29 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| A1 | 30 | 4.13 | Agree | Acceptable |
| A2 | 30 | 4.33 | Strongly Agree | Highly Acceptable |
| A3 | 30 | 4.47 | Strongly Agree | Highly Acceptable |
| A4 | 30 | 3.73 | Agree | Acceptable |
| A5 | 30 | 4.37 | Strongly Agree | Highly Acceptable |
| A6 | 30 | 4.47 | Strongly Agree | Highly Acceptable |
| A7 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A8 | 30 | 4.10 | Agree | Acceptable |
| A9 | 30 | 4.43 | Strongly Agree | Highly Acceptable |
| A10 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A11 | 30 | 3.63 | Agree | Acceptable |
| A12 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A13 | 30 | 4.13 | Agree | Acceptable |
| A14 | 30 | 4.20 | Agree | Acceptable |
| A15 | 30 | 4.37 | Strongly Agree | Highly Acceptable |
| A16 | 30 | 4.17 | Agree | Acceptable |
| A17 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A18 | 30 | 3.97 | Agree | Acceptable |
| A19 | 30 | 4.13 | Agree | Acceptable |
| A20 | 30 | 4.03 | Agree | Acceptable |
| A21 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A22 | 30 | 4.20 | Agree | Acceptable |
| A23 | 30 | 4.13 | Agree | Acceptable |
| A24 | 30 | 4.43 | Strongly Agree | Highly Acceptable |
| A25 | 30 | 3.87 | Agree | Acceptable |
| A26 | 30 | 4.10 | Agree | Acceptable |
| A27 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A28 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A29 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A30 | 30 | 4.47 | Strongly Agree | Highly Acceptable |

### Expert respondents (n = 5)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 75 | 4.36 | Strongly Agree | Highly Acceptable |
| Performance Efficiency | 50 | 4.34 | Strongly Agree | Highly Acceptable |
| Usability | 75 | 4.39 | Strongly Agree | Highly Acceptable |
| Security | 50 | 4.42 | Strongly Agree | Highly Acceptable |
| AI Feature Quality | 50 | 4.44 | Strongly Agree | Highly Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| Functional correctness | 25 | 4.56 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 25 | 4.24 | Strongly Agree | Highly Acceptable |
| Time behaviour | 25 | 4.32 | Strongly Agree | Highly Acceptable |
| Resource utilization | 25 | 4.36 | Strongly Agree | Highly Acceptable |
| Learnability | 25 | 4.56 | Strongly Agree | Highly Acceptable |
| Operability | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| User interface aesthetics | 25 | 4.32 | Strongly Agree | Highly Acceptable |
| Confidentiality | 25 | 4.60 | Strongly Agree | Highly Acceptable |
| Integrity | 25 | 4.24 | Strongly Agree | Highly Acceptable |
| AI feedback accuracy | 25 | 4.40 | Strongly Agree | Highly Acceptable |
| AI exercise correctness and variety | 25 | 4.48 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| B1 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B2 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B3 | 5 | 4.00 | Agree | Acceptable |
| B4 | 5 | 3.60 | Agree | Acceptable |
| B5 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B6 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B7 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B8 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B9 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B10 | 5 | 4.20 | Agree | Acceptable |
| B11 | 5 | 4.20 | Agree | Acceptable |
| B12 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B13 | 5 | 3.80 | Agree | Acceptable |
| B14 | 5 | 4.00 | Agree | Acceptable |
| B15 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B16 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B17 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B18 | 5 | 4.00 | Agree | Acceptable |
| B19 | 5 | 4.00 | Agree | Acceptable |
| B20 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B21 | 5 | 4.20 | Agree | Acceptable |
| B22 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B23 | 5 | 4.20 | Agree | Acceptable |
| B24 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B25 | 5 | 4.00 | Agree | Acceptable |
| B26 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B27 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B28 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B29 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B30 | 5 | 4.20 | Agree | Acceptable |
| B31 | 5 | 4.20 | Agree | Acceptable |
| B32 | 5 | 4.00 | Agree | Acceptable |
| B33 | 5 | 4.00 | Agree | Acceptable |
| B34 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B35 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B36 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B37 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B38 | 5 | 4.20 | Agree | Acceptable |
| B39 | 5 | 4.00 | Agree | Acceptable |
| B40 | 5 | 4.00 | Agree | Acceptable |
| B41 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B42 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B43 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B44 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B45 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B46 | 5 | 4.00 | Agree | Acceptable |
| B47 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B48 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B49 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B50 | 5 | 3.80 | Agree | Acceptable |
| B51 | 5 | 4.20 | Agree | Acceptable |
| B52 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B53 | 5 | 4.00 | Agree | Acceptable |
| B54 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B55 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B56 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B57 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B58 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B59 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B60 | 5 | 4.00 | Agree | Acceptable |

### Reliability (pilot, Cronbach's alpha per dimension)

| Questionnaire | Dimension | Items | Complete responses | Alpha | Interpretation |
| --- | --- | --- | --- | --- | --- |
| Student | Functional Suitability | 15 | 10 | 0.939 | good |
| Student | Usability | 15 | 10 | 0.936 | good |

Alpha uses complete pilot responses only (listwise). 0.70 acceptable, 0.80 good.

## 4.10 AI Output Quality

One rater (the thesis adviser): no kappa. Each criterion and the overall AOQS must reach 4.00.

### Round: pre-deployment (60 AI outputs, 10 fallback explanations for comparison)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 60 | 4.37 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 60 | 4.47 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 60 | 4.43 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 30 | 4.00 | Agree (Acceptable) | yes |
| **AOQS** | 210 | 4.36 | Strongly Agree (Highly Acceptable) | yes |

**Accepted.**

| Fallback explanations (comparison) | Ratings | Mean |
| --- | --- | --- |
| Clarity | 10 | 4.30 |
| Accuracy | 10 | 4.30 |
| Relevance | 10 | 4.40 |

### Round: audit (30 AI outputs)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 30 | 4.33 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 30 | 4.43 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 30 | 4.50 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 10 | 3.90 | Agree (Acceptable) | no |
| **AOQS** | 100 | 4.37 | Strongly Agree (Highly Acceptable) | yes |

**Not accepted.** Below 4.00: variety.

## 4.11 Diagnostic error log and practice

Total recorded misconception occurrences: 978.

| Misconception | Connective | f | % |
| --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | negation | 81 | 8.3 |
| `NEG_FALSE_NOT_INVERTED` | negation | 65 | 6.6 |
| `AND_ALL_TRUE_REJECTED` | conjunction | 53 | 5.4 |
| `AND_FALSE_OPERAND_ACCEPTED` | conjunction | 80 | 8.2 |
| `OR_TRUE_OPERAND_REJECTED` | disjunction | 64 | 6.5 |
| `OR_ALL_FALSE_ACCEPTED` | disjunction | 76 | 7.8 |
| `IMP_TRUE_CASE_REJECTED` | implication | 131 | 13.4 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | implication | 150 | 15.3 |
| `IFF_MATCH_REJECTED` | biconditional | 139 | 14.2 |
| `IFF_MISMATCH_ACCEPTED` | biconditional | 139 | 14.2 |

| Connective | f | % |
| --- | --- | --- |
| Negation | 146 | 14.9 |
| Conjunction | 133 | 13.6 |
| Disjunction | 140 | 14.3 |
| Implication | 281 | 28.7 |
| Biconditional | 278 | 28.4 |

| Per participant | n | Mean | SD | Median | Min | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Time on task (minutes, reconstructed sessions) | 33 | 162.45 | 15.56 | 163.10 | 110.70 | 189.60 |
| Practice items attempted | 33 | 80.94 | 19.21 | 79.00 | 52.00 | 114.00 |
| Distinct practice exercises | 33 | 55.45 | 13.60 | 55.00 | 31.00 | 82.00 |

Remediation episodes (remediation-v2):

| Misconception | Opened | Resolved | Needs support | Resolution rate | Median attempts to resolve |
| --- | --- | --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | 9 | 6 | 2 | 66.7% | 7.5 |
| `NEG_FALSE_NOT_INVERTED` | 5 | 3 | 1 | 60.0% | 4.0 |
| `AND_ALL_TRUE_REJECTED` | 4 | 3 | 1 | 75.0% | 6.0 |
| `AND_FALSE_OPERAND_ACCEPTED` | 6 | 4 | 1 | 66.7% | 6.0 |
| `OR_TRUE_OPERAND_REJECTED` | 4 | 4 | 0 | 100.0% | 4.5 |
| `OR_ALL_FALSE_ACCEPTED` | 7 | 5 | 1 | 71.4% | 7.0 |
| `IMP_TRUE_CASE_REJECTED` | 19 | 13 | 2 | 68.4% | 5.0 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | 18 | 10 | 4 | 55.6% | 5.0 |
| `IFF_MATCH_REJECTED` | 12 | 8 | 0 | 66.7% | 7.5 |
| `IFF_MISMATCH_ACCEPTED` | 8 | 4 | 2 | 50.0% | 5.5 |

## Method notes

- Shapiro-Wilk: Royston (1995) AS R94, ported from R's `swilk.c`. p >= .05 is treated as normal.
- Pre/post: if the gains are normal, a two-tailed paired t-test with Cohen's d = mean gain / SD of gains (0.20 small, 0.50 medium, 0.80 large). Otherwise a Wilcoxon signed-rank test as in R: zero differences dropped, exact distribution when n < 50 with no ties and no zeros, otherwise the normal approximation with tie and continuity correction. The effect size is the matched-pairs rank-biserial r = (T+ - T-)/(T+ + T-).
- Hake: class-average g from mean pre % and mean post %; individual g excludes pre = 100%. High >= 0.70, medium 0.30-0.69, low < 0.30.
- CTA: final score = mean of the two raters, or the third rater's total where a third rater scored all three tasks. Only adviser- or expert-approved instruments count; pilot submissions are excluded. ICC from the two primary raters.
- Objective 5: Pearson r if both variables pass Shapiro-Wilk, otherwise Spearman rho (t-distribution p, as SciPy).
- Questionnaires: weighted mean = mean of all responses for the item, sub-characteristic or dimension, rounded to 2 decimals, then Table 3-9.
