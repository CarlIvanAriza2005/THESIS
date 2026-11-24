# Chapter 4 results (SYNTHETIC DEMO)

> **SYNTHETIC DATA: 35 invented accounts plus 5 invented pilot accounts from scripts/generate-fake-study-data.js (seed chapter4-demo), with an invented questionnaire map. These are not study results and must not be cited.**

Generated 2026-11-24 by `backend/scripts/analyze-study.js` (read-only). Every number is also in the JSON file. Inputs: export, questionnaire, questionnaireMap, pilot, aiRatings.

## 4.1 Respondents and data completeness

|  | n |
| --- | --- |
| Accounts in the export | 40 |
| Test accounts excluded | 2 |
| Pilot accounts excluded (timing reference only) | 5 |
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
| S-370b07b24bdf | post-test, CTA |
| S-97e5b6f6c3a3 | CTA |
| S-ce7a721c7ade | CTA rating incomplete |

## 4.2 Normality (Shapiro-Wilk)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 32 | 0.977 | .707 | yes |
| Post-test % | 32 | 0.944 | .095 | yes |
| Gain (post - pre) | 32 | 0.975 | .632 | yes |

## 4.3 Pre-test and post-test

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 32 | 50.62 | 20.24 | 53.33 |
| Post-test | 32 | 63.96 | 21.68 | 66.67 |
| Gain (points) | 32 | 13.33 | 14.66 | 13.33 |

**Test:** paired t-test, chosen because the gains were normally distributed. t(31) = 5.143, p < .001, d = 0.91 (large).

Mean gain 13.33 points, 95% CI [8.05, 18.62].

## 4.4 Normalized gain (Hake)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.270 | low |
| Mean of individual g (n = 31; 1 excluded with pre = 100%) | 0.293 | low |

## 4.5 Mastery gain per connective (3 items each; descriptive)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 3 | 57.29 (30.80) | 69.79 (33.18) | 12.50 (42.12) | 0.293 (low) |
| Conjunction | 3 | 53.13 (31.52) | 63.54 (33.18) | 10.42 (37.33) | 0.222 (low) |
| Disjunction | 3 | 50.00 (34.91) | 65.63 (31.09) | 15.62 (36.89) | 0.313 (medium) |
| Implication | 3 | 48.96 (29.31) | 51.04 (30.51) | 2.08 (37.80) | 0.041 (low) |
| Biconditional | 3 | 43.75 (37.33) | 69.79 (30.95) | 26.04 (31.38) | 0.463 (medium) |

Descriptive only: with 3 items per connective, scores move in steps of 33.3 points, too coarse for per-connective significance tests.

## 4.6 Reliability of the mastery test (KR-20)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 33 | 15 | 0.668 | below 0.70 |
| Posttest | 32 | 15 | 0.735 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

## 4.7 Critical Thinking Transfer (CTA)

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 30; mean 68.70%, SD 16.11, median 67.36.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 6 | 20.0 |
| Moderate | 70-84 | 6 | 20.0 |
| Partial | 55-69 | 13 | 43.3 |
| Minimal | below 55 | 5 | 16.7 |

Final scores: 28 mean of two raters, 2 third-rater resolution; 1 submission(s) incomplete; 0 pilot submission(s) excluded.

| Inter-rater reliability (two primary raters) | Value |
| --- | --- |
| Submissions | 30 |
| ICC(2,1) two-way random, absolute agreement, single measures | 0.958 (meets 0.75) |
| ICC(2,k) average measures | 0.979 |

## 4.8 Mastery gain and critical thinking transfer (Objective 5)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.970 | .544 | yes |
| CTA % | 0.981 | .841 | yes |

**Pearson r** = 0.443, p = .014, n = 30.

## 4.9 ISO/IEC 25010 questionnaires

### Student respondents (n = 30)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 450 | 4.13 | Agree | Acceptable |
| Usability | 450 | 4.09 | Agree | Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 150 | 4.15 | Agree | Acceptable |
| Functional correctness | 150 | 4.22 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 150 | 4.03 | Agree | Acceptable |
| Learnability | 150 | 4.15 | Agree | Acceptable |
| Operability | 150 | 3.97 | Agree | Acceptable |
| User interface aesthetics | 150 | 4.16 | Agree | Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| A1 | 30 | 4.10 | Agree | Acceptable |
| A2 | 30 | 4.43 | Strongly Agree | Highly Acceptable |
| A3 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A4 | 30 | 3.70 | Agree | Acceptable |
| A5 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A6 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A7 | 30 | 4.17 | Agree | Acceptable |
| A8 | 30 | 4.33 | Strongly Agree | Highly Acceptable |
| A9 | 30 | 4.17 | Agree | Acceptable |
| A10 | 30 | 4.20 | Agree | Acceptable |
| A11 | 30 | 3.57 | Agree | Acceptable |
| A12 | 30 | 4.20 | Agree | Acceptable |
| A13 | 30 | 4.13 | Agree | Acceptable |
| A14 | 30 | 4.10 | Agree | Acceptable |
| A15 | 30 | 4.13 | Agree | Acceptable |
| A16 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A17 | 30 | 4.17 | Agree | Acceptable |
| A18 | 30 | 3.80 | Agree | Acceptable |
| A19 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A20 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A21 | 30 | 4.03 | Agree | Acceptable |
| A22 | 30 | 4.00 | Agree | Acceptable |
| A23 | 30 | 4.10 | Agree | Acceptable |
| A24 | 30 | 4.20 | Agree | Acceptable |
| A25 | 30 | 3.50 | Agree | Acceptable |
| A26 | 30 | 4.10 | Agree | Acceptable |
| A27 | 30 | 4.17 | Agree | Acceptable |
| A28 | 30 | 4.17 | Agree | Acceptable |
| A29 | 30 | 4.20 | Agree | Acceptable |
| A30 | 30 | 4.17 | Agree | Acceptable |

### Expert respondents (n = 5)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 75 | 4.32 | Strongly Agree | Highly Acceptable |
| Performance Efficiency | 50 | 4.36 | Strongly Agree | Highly Acceptable |
| Usability | 75 | 4.32 | Strongly Agree | Highly Acceptable |
| Security | 50 | 4.20 | Agree | Acceptable |
| AI Feature Quality | 50 | 4.28 | Strongly Agree | Highly Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 25 | 4.36 | Strongly Agree | Highly Acceptable |
| Functional correctness | 25 | 4.32 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| Time behaviour | 25 | 4.32 | Strongly Agree | Highly Acceptable |
| Resource utilization | 25 | 4.40 | Strongly Agree | Highly Acceptable |
| Learnability | 25 | 4.44 | Strongly Agree | Highly Acceptable |
| Operability | 25 | 4.24 | Strongly Agree | Highly Acceptable |
| User interface aesthetics | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| Confidentiality | 25 | 4.28 | Strongly Agree | Highly Acceptable |
| Integrity | 25 | 4.12 | Agree | Acceptable |
| AI feedback accuracy | 25 | 4.24 | Strongly Agree | Highly Acceptable |
| AI exercise correctness and variety | 25 | 4.32 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| B1 | 5 | 5.00 | Strongly Agree | Highly Acceptable |
| B2 | 5 | 4.20 | Agree | Acceptable |
| B3 | 5 | 4.20 | Agree | Acceptable |
| B4 | 5 | 4.00 | Agree | Acceptable |
| B5 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B6 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B7 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B8 | 5 | 4.20 | Agree | Acceptable |
| B9 | 5 | 4.20 | Agree | Acceptable |
| B10 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B11 | 5 | 3.60 | Agree | Acceptable |
| B12 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B13 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B14 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B15 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B16 | 5 | 4.20 | Agree | Acceptable |
| B17 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B18 | 5 | 4.00 | Agree | Acceptable |
| B19 | 5 | 4.00 | Agree | Acceptable |
| B20 | 5 | 5.00 | Strongly Agree | Highly Acceptable |
| B21 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B22 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B23 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B24 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B25 | 5 | 3.80 | Agree | Acceptable |
| B26 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B27 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B28 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B29 | 5 | 4.20 | Agree | Acceptable |
| B30 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B31 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B32 | 5 | 3.80 | Agree | Acceptable |
| B33 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B34 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B35 | 5 | 4.00 | Agree | Acceptable |
| B36 | 5 | 4.20 | Agree | Acceptable |
| B37 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B38 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B39 | 5 | 3.80 | Agree | Acceptable |
| B40 | 5 | 3.80 | Agree | Acceptable |
| B41 | 5 | 4.00 | Agree | Acceptable |
| B42 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B43 | 5 | 4.20 | Agree | Acceptable |
| B44 | 5 | 4.80 | Strongly Agree | Highly Acceptable |
| B45 | 5 | 4.00 | Agree | Acceptable |
| B46 | 5 | 4.00 | Agree | Acceptable |
| B47 | 5 | 3.40 | Moderately Agree | Moderately Acceptable |
| B48 | 5 | 4.20 | Agree | Acceptable |
| B49 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B50 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B51 | 5 | 4.00 | Agree | Acceptable |
| B52 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B53 | 5 | 3.60 | Agree | Acceptable |
| B54 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B55 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B56 | 5 | 4.40 | Strongly Agree | Highly Acceptable |
| B57 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B58 | 5 | 4.60 | Strongly Agree | Highly Acceptable |
| B59 | 5 | 4.20 | Agree | Acceptable |
| B60 | 5 | 3.80 | Agree | Acceptable |

### Reliability (pilot, Cronbach's alpha per dimension)

| Questionnaire | Dimension | Items | Complete responses | Alpha | Interpretation |
| --- | --- | --- | --- | --- | --- |
| Student | Functional Suitability | 15 | 10 | 0.887 | good |
| Student | Usability | 15 | 10 | 0.851 | good |

Alpha uses complete pilot responses only (listwise). 0.70 acceptable, 0.80 good.

## 4.10 AI Output Quality

One rater (the thesis adviser): no kappa. Each criterion and the overall AOQS must reach 4.00.

### Round: pre-deployment (60 AI outputs, 10 fallback explanations for comparison)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 60 | 4.27 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 60 | 4.50 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 60 | 4.37 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 30 | 4.07 | Agree (Acceptable) | yes |
| **AOQS** | 210 | 4.33 | Strongly Agree (Highly Acceptable) | yes |

**Accepted.**

| Fallback explanations (comparison) | Ratings | Mean |
| --- | --- | --- |
| Clarity | 10 | 4.20 |
| Accuracy | 10 | 4.30 |
| Relevance | 10 | 4.50 |

### Round: audit (30 AI outputs)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 30 | 4.47 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 30 | 4.30 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 30 | 4.53 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 10 | 3.90 | Agree (Acceptable) | no |
| **AOQS** | 100 | 4.38 | Strongly Agree (Highly Acceptable) | yes |

**Not accepted.** Below 4.00: variety.

## 4.11 Diagnostic error log and practice

Total recorded misconception occurrences: 951.

| Misconception | Connective | f | % |
| --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | negation | 61 | 6.4 |
| `NEG_FALSE_NOT_INVERTED` | negation | 59 | 6.2 |
| `AND_ALL_TRUE_REJECTED` | conjunction | 72 | 7.6 |
| `AND_FALSE_OPERAND_ACCEPTED` | conjunction | 70 | 7.4 |
| `OR_TRUE_OPERAND_REJECTED` | disjunction | 77 | 8.1 |
| `OR_ALL_FALSE_ACCEPTED` | disjunction | 69 | 7.3 |
| `IMP_TRUE_CASE_REJECTED` | implication | 133 | 14.0 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | implication | 123 | 12.9 |
| `IFF_MATCH_REJECTED` | biconditional | 144 | 15.1 |
| `IFF_MISMATCH_ACCEPTED` | biconditional | 143 | 15.0 |

| Connective | f | % |
| --- | --- | --- |
| Negation | 120 | 12.6 |
| Conjunction | 142 | 14.9 |
| Disjunction | 146 | 15.4 |
| Implication | 256 | 26.9 |
| Biconditional | 287 | 30.2 |

| Per participant | n | Mean | SD | Median | Min | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Time on task (minutes, reconstructed sessions) | 33 | 165.78 | 9.80 | 166.10 | 145.60 | 190.80 |
| Practice items attempted | 33 | 78.03 | 21.27 | 82.00 | 45.00 | 114.00 |
| Distinct practice exercises | 33 | 56.36 | 17.88 | 55.00 | 27.00 | 88.00 |

Remediation episodes (remediation-v2):

| Misconception | Opened | Resolved | Needs support | Resolution rate | Median attempts to resolve |
| --- | --- | --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | 3 | 3 | 0 | 100.0% | 4.0 |
| `NEG_FALSE_NOT_INVERTED` | 5 | 4 | 1 | 80.0% | 3.5 |
| `AND_ALL_TRUE_REJECTED` | 6 | 5 | 0 | 83.3% | 6.0 |
| `AND_FALSE_OPERAND_ACCEPTED` | 3 | 2 | 0 | 66.7% | 6.0 |
| `OR_TRUE_OPERAND_REJECTED` | 8 | 5 | 1 | 62.5% | 6.0 |
| `OR_ALL_FALSE_ACCEPTED` | 3 | 2 | 0 | 66.7% | 5.5 |
| `IMP_TRUE_CASE_REJECTED` | 22 | 15 | 5 | 68.2% | 6.0 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | 17 | 12 | 2 | 70.6% | 6.5 |
| `IFF_MATCH_REJECTED` | 13 | 9 | 1 | 69.2% | 7.0 |
| `IFF_MISMATCH_ACCEPTED` | 11 | 10 | 1 | 90.9% | 6.5 |

## 4.12 Test-taking effort and answer patterns

Response Time Effort (Wise & Kong, 2005): an item's threshold is 10% of its mean pilot response time (NT10), at least 2 s; items without pilot times use 2 s. RTE is the share of a participant's timed items answered at or above the threshold; RTE < 0.90 is flagged. A test whose answers are all the same or strictly alternating is flagged too. Response time = active time with the question on screen.

|  | n |
| --- | --- |
| Pilot accounts (timing reference) | 5 |
| Pilot timing rows | 150 |
| Participants with timing | 33 |
| Items with an NT10 threshold (rest at the floor) | 29 |
| **Flagged participants** | **3** |

| Participant | Pre-test RTE | Post-test RTE | Reasons |
| --- | --- | --- | --- |
| S-0d74e6152fdb | 1.00 | 0.67 | posttest RTE < 0.90 |
| S-42f2aa03a789 | 1.00 | 0.67 | posttest RTE < 0.90 |
| S-e13df2d53e25 | 1.00 | 1.00 | posttest all answers the same |

### Pre/post results excluding flagged participants (3 excluded; 29 paired)

The same analyses as 4.2-4.6 and 4.8, without the flagged participants. Compare with the results for all participants above.

#### 4.2x Normality (Shapiro-Wilk) (excluding flagged participants)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 29 | 0.974 | .679 | yes |
| Post-test % | 29 | 0.946 | .148 | yes |
| Gain (post - pre) | 29 | 0.971 | .601 | yes |

#### 4.3x Pre-test and post-test (excluding flagged participants)

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 29 | 50.34 | 20.75 | 53.33 |
| Post-test | 29 | 63.68 | 21.28 | 66.67 |
| Gain (points) | 29 | 13.33 | 14.03 | 13.33 |

**Test:** paired t-test, chosen because the gains were normally distributed. t(28) = 5.118, p < .001, d = 0.95 (large).

Mean gain 13.33 points, 95% CI [8.00, 18.67].

#### 4.4x Normalized gain (Hake) (excluding flagged participants)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.269 | low |
| Mean of individual g (n = 28; 1 excluded with pre = 100%) | 0.287 | low |

#### 4.5x Mastery gain per connective (3 items each; descriptive) (excluding flagged participants)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 3 | 57.47 (29.41) | 68.97 (33.25) | 11.49 (40.11) | 0.270 (low) |
| Conjunction | 3 | 54.02 (32.63) | 60.92 (33.42) | 6.90 (37.14) | 0.150 (low) |
| Disjunction | 3 | 50.57 (35.21) | 64.37 (30.77) | 13.79 (38.34) | 0.279 (low) |
| Implication | 3 | 47.13 (28.89) | 52.87 (30.23) | 5.75 (34.58) | 0.109 (low) |
| Biconditional | 3 | 42.53 (37.69) | 71.26 (30.50) | 28.74 (31.78) | 0.500 (medium) |

Descriptive only: with 3 items per connective, scores move in steps of 33.3 points, too coarse for per-connective significance tests.

#### 4.6x Reliability of the mastery test (KR-20) (excluding flagged participants)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 30 | 15 | 0.688 | below 0.70 |
| Posttest | 29 | 15 | 0.719 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

#### 4.8x Mastery gain and critical thinking transfer (Objective 5) (excluding flagged participants)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.968 | .560 | yes |
| CTA % | 0.982 | .899 | yes |

**Pearson r** = 0.464, p = .015, n = 27.

## Method notes

- Shapiro-Wilk: Royston (1995) AS R94, ported from R's `swilk.c`. p >= .05 is treated as normal.
- Pre/post: if the gains are normal, a two-tailed paired t-test with Cohen's d = mean gain / SD of gains (0.20 small, 0.50 medium, 0.80 large). Otherwise a Wilcoxon signed-rank test as in R: zero differences dropped, exact distribution when n < 50 with no ties and no zeros, otherwise the normal approximation with tie and continuity correction. The effect size is the matched-pairs rank-biserial r = (T+ - T-)/(T+ + T-).
- Hake: class-average g from mean pre % and mean post %; individual g excludes pre = 100%. High >= 0.70, medium 0.30-0.69, low < 0.30.
- CTA: final score = mean of the two raters, or the third rater's total where a third rater scored all three tasks. Only adviser- or expert-approved instruments count; pilot submissions are excluded. ICC from the two primary raters.
- Objective 5: Pearson r if both variables pass Shapiro-Wilk, otherwise Spearman rho (t-distribution p, as SciPy).
- Questionnaires: weighted mean = mean of all responses for the item, sub-characteristic or dimension, rounded to 2 decimals, then Table 3-9.
