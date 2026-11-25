# Chapter 4 results (SYNTHETIC DEMO)

> **SYNTHETIC DATA: 35 invented accounts from scripts/generate-fake-study-data.js (seed chapter4-demo), with an invented questionnaire map. These are not study results and must not be cited.**

Generated 2026-11-25 by `backend/scripts/analyze-study.js` (read-only). Every number is also in the JSON file. Inputs: export, questionnaire, questionnaireMap, aiRatings.

## 4.1 Respondents and data completeness

|  | n |
| --- | --- |
| Accounts in the export | 35 |
| Test accounts excluded | 2 |
| Participants analysed | 33 |
| Took the pre-test (pretest-v5, 15 items) | 33 |
| Took the post-test (posttest-v5, 15 items) | 32 |
| Pre-test and post-test (paired) | 32 |
| CTA submitted (scored automatically) | 30 |
| **Complete datasets** (pre-test, post-test, CTA; target 30) | **30** |
| Student questionnaire responses | 30 |

**Attrition** (participants missing an instrument):

| Participant | Missing |
| --- | --- |
| S-3d3b340fbcf1 | CTA |
| S-be4436391fc2 | post-test, CTA |
| S-ed14f9c0835c | CTA |

## 4.2 Normality (Shapiro-Wilk)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 32 | 0.962 | .303 | yes |
| Post-test % | 32 | 0.970 | .487 | yes |
| Gain (post - pre) | 32 | 0.905 | .008 | no |

## 4.3 Pre-test and post-test

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 32 | 47.71 | 23.71 | 46.67 |
| Post-test | 32 | 61.04 | 22.28 | 60.00 |
| Gain (points) | 32 | 13.33 | 15.15 | 13.33 |

**Test:** Wilcoxon signed-rank, chosen because the gains were not normally distributed. T = 59.0 (T+ = 437.0, T- = 59.0), z = 3.697, p < .001, r = 0.76.

Mean gain 13.33 points, 95% CI [7.87, 18.79].

## 4.4 Normalized gain (Hake)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.255 | low |
| Mean of individual g (n = 32; 0 excluded with pre = 100%) | 0.241 | low |

## 4.5 Mastery gain per connective (3 items each; descriptive)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 3 | 59.37 (34.64) | 56.25 (33.27) | -3.13 (40.92) | -0.077 (low) |
| Conjunction | 3 | 48.96 (32.77) | 66.67 (25.40) | 17.71 (39.70) | 0.347 (medium) |
| Disjunction | 3 | 51.04 (30.51) | 68.75 (30.45) | 17.71 (33.85) | 0.362 (medium) |
| Implication | 3 | 42.71 (30.80) | 54.17 (36.66) | 11.46 (40.26) | 0.200 (low) |
| Biconditional | 3 | 36.46 (32.08) | 59.38 (33.58) | 22.92 (35.36) | 0.361 (medium) |

Descriptive only: with 3 items per connective, scores move in steps of 33.3 points, too coarse for per-connective significance tests.

**Per level (descriptive), beside the totals:** correct answers M (SD) out of the items at each level, and the percentage.

| Level | Items | Pre correct M (SD) | Post correct M (SD) | Pre % M (SD) | Post % M (SD) | Gain M (SD) |
| --- | --- | --- | --- | --- | --- | --- |
| Level 2 | 10 | 5.34 (2.61) | 6.88 (2.37) | 53.44 (26.10) | 68.75 (23.66) | 15.31 (15.24) |
| Level 3 | 5 | 1.81 (1.38) | 2.28 (1.49) | 36.25 (27.56) | 45.63 (29.72) | 9.38 (28.28) |
| Total | 15 |  |  | 47.71 (23.71) | 61.04 (22.28) | 13.33 (15.15) |

No significance tests per level: the levels are descriptive; the pre/post test above uses the total.

## 4.6 Reliability of the mastery test (KR-20)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 33 | 15 | 0.771 | acceptable |
| Posttest | 32 | 15 | 0.750 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

## 4.7 Critical Thinking Transfer (CTA)

Ordered multiple choice, scored automatically: each answer is the rubric level (1-4) of the chosen option for its criterion; the existing rubric code totals the 12 levels (raw 12-48). There are no raters, so no inter-rater reliability.

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 30; mean 64.44%, SD 16.25, median 63.89.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 3 | 10.0 |
| Moderate | 70-84 | 9 | 30.0 |
| Partial | 55-69 | 10 | 33.3 |
| Minimal | below 55 | 8 | 26.7 |

Instrument review status of the scored attempts: author-reviewed 30; 0 attempt(s) incomplete.

| Reliability over the 12 CTA items | Value |
| --- | --- |
| Items (k) | 12 |
| Complete attempts (n) | 30 |
| Cronbach's alpha | 0.788 (acceptable) |

**CTA effort screening:** a response under 5 s is a rapid guess; a participant is flagged when CTA RTE < 0.90 or the same displayed position was chosen on all 12 questions. Flagged: 2.

| Participant | CTA RTE | Reasons |
| --- | --- | --- |
| S-d2ea7eeeda24 | 1.00 | CTA: same displayed position on all 12 questions |
| S-bda58bed0086 | 0.67 | CTA RTE < 0.90 |

### CTA excluding CTA-flagged participants (2 excluded)

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 28; mean 64.68%, SD 16.80, median 65.28.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 3 | 10.7 |
| Moderate | 70-84 | 9 | 32.1 |
| Partial | 55-69 | 8 | 28.6 |
| Minimal | below 55 | 8 | 28.6 |

## 4.8 Mastery gain and critical thinking transfer (Objective 5)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.911 | .016 | no |
| CTA % | 0.978 | .770 | yes |

**Spearman rho** = 0.158, p = .405, n = 30. Spearman is used because at least one variable is not normally distributed.

## 4.9 ISO/IEC 25010 questionnaires

### Student respondents (n = 30)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 450 | 4.18 | Agree | Acceptable |
| Usability | 450 | 4.17 | Agree | Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 150 | 4.23 | Strongly Agree | Highly Acceptable |
| Functional correctness | 150 | 4.24 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 150 | 4.07 | Agree | Acceptable |
| Learnability | 150 | 4.13 | Agree | Acceptable |
| Operability | 150 | 4.15 | Agree | Acceptable |
| User interface aesthetics | 150 | 4.23 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| A1 | 30 | 4.40 | Strongly Agree | Highly Acceptable |
| A2 | 30 | 4.20 | Agree | Acceptable |
| A3 | 30 | 4.37 | Strongly Agree | Highly Acceptable |
| A4 | 30 | 3.93 | Agree | Acceptable |
| A5 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A6 | 30 | 4.40 | Strongly Agree | Highly Acceptable |
| A7 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A8 | 30 | 4.20 | Agree | Acceptable |
| A9 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A10 | 30 | 4.10 | Agree | Acceptable |
| A11 | 30 | 3.57 | Agree | Acceptable |
| A12 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A13 | 30 | 4.10 | Agree | Acceptable |
| A14 | 30 | 4.10 | Agree | Acceptable |
| A15 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A16 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A17 | 30 | 4.17 | Agree | Acceptable |
| A18 | 30 | 3.57 | Agree | Acceptable |
| A19 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A20 | 30 | 4.33 | Strongly Agree | Highly Acceptable |
| A21 | 30 | 4.13 | Agree | Acceptable |
| A22 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A23 | 30 | 4.17 | Agree | Acceptable |
| A24 | 30 | 4.37 | Strongly Agree | Highly Acceptable |
| A25 | 30 | 3.87 | Agree | Acceptable |
| A26 | 30 | 4.17 | Agree | Acceptable |
| A27 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A28 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A29 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A30 | 30 | 4.20 | Agree | Acceptable |

### Expert respondents (n = 3)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 45 | 4.09 | Agree | Acceptable |
| Performance Efficiency | 30 | 4.07 | Agree | Acceptable |
| Usability | 45 | 4.20 | Agree | Acceptable |
| Security | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| AI Feature Quality | 30 | 4.20 | Agree | Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 15 | 4.13 | Agree | Acceptable |
| Functional correctness | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 15 | 3.87 | Agree | Acceptable |
| Time behaviour | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| Resource utilization | 15 | 3.87 | Agree | Acceptable |
| Learnability | 15 | 4.20 | Agree | Acceptable |
| Operability | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| User interface aesthetics | 15 | 4.13 | Agree | Acceptable |
| Confidentiality | 15 | 4.53 | Strongly Agree | Highly Acceptable |
| Integrity | 15 | 3.93 | Agree | Acceptable |
| AI feedback accuracy | 15 | 4.20 | Agree | Acceptable |
| AI exercise correctness and variety | 15 | 4.20 | Agree | Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| B1 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B2 | 3 | 3.67 | Agree | Acceptable |
| B3 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B4 | 3 | 3.67 | Agree | Acceptable |
| B5 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B6 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B7 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B8 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B9 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B10 | 3 | 4.00 | Agree | Acceptable |
| B11 | 3 | 3.33 | Moderately Agree | Moderately Acceptable |
| B12 | 3 | 4.00 | Agree | Acceptable |
| B13 | 3 | 3.33 | Moderately Agree | Moderately Acceptable |
| B14 | 3 | 3.67 | Agree | Acceptable |
| B15 | 3 | 5.00 | Strongly Agree | Highly Acceptable |
| B16 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B17 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B18 | 3 | 3.67 | Agree | Acceptable |
| B19 | 3 | 4.00 | Agree | Acceptable |
| B20 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B21 | 3 | 4.00 | Agree | Acceptable |
| B22 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B23 | 3 | 3.67 | Agree | Acceptable |
| B24 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B25 | 3 | 3.00 | Moderately Agree | Moderately Acceptable |
| B26 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B27 | 3 | 3.67 | Agree | Acceptable |
| B28 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B29 | 3 | 3.67 | Agree | Acceptable |
| B30 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B31 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B32 | 3 | 4.00 | Agree | Acceptable |
| B33 | 3 | 4.00 | Agree | Acceptable |
| B34 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B35 | 3 | 4.00 | Agree | Acceptable |
| B36 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B37 | 3 | 3.67 | Agree | Acceptable |
| B38 | 3 | 4.00 | Agree | Acceptable |
| B39 | 3 | 3.67 | Agree | Acceptable |
| B40 | 3 | 5.00 | Strongly Agree | Highly Acceptable |
| B41 | 3 | 5.00 | Strongly Agree | Highly Acceptable |
| B42 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B43 | 3 | 4.00 | Agree | Acceptable |
| B44 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B45 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B46 | 3 | 3.67 | Agree | Acceptable |
| B47 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B48 | 3 | 3.67 | Agree | Acceptable |
| B49 | 3 | 3.67 | Agree | Acceptable |
| B50 | 3 | 4.00 | Agree | Acceptable |
| B51 | 3 | 4.00 | Agree | Acceptable |
| B52 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B53 | 3 | 3.67 | Agree | Acceptable |
| B54 | 3 | 4.00 | Agree | Acceptable |
| B55 | 3 | 5.00 | Strongly Agree | Highly Acceptable |
| B56 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B57 | 3 | 4.00 | Agree | Acceptable |
| B58 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B59 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B60 | 3 | 3.67 | Agree | Acceptable |

### Reliability (student questionnaire, study sample, Cronbach's alpha per dimension)

| Questionnaire | Dimension | Items | Complete responses | Alpha | Interpretation |
| --- | --- | --- | --- | --- | --- |
| Student | Functional Suitability | 15 | 30 | 0.656 | below 0.70 |
| Student | Usability | 15 | 30 | 0.705 | acceptable |

Alpha uses the student respondents' complete responses (listwise). 0.70 acceptable, 0.80 good. The expert questionnaire (three IT experts) is reported with weighted means only.

## 4.10 AI Output Quality

One rater (the thesis adviser): no kappa. Each criterion and the overall AOQS must reach 4.00.

### Round: pre-deployment (60 AI outputs, 10 fallback explanations for comparison)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 60 | 4.25 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 60 | 4.38 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 60 | 4.43 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 30 | 3.90 | Agree (Acceptable) | no |
| **AOQS** | 210 | 4.29 | Strongly Agree (Highly Acceptable) | yes |

**Not accepted.** Below 4.00: variety.

| Fallback explanations (comparison) | Ratings | Mean |
| --- | --- | --- |
| Clarity | 10 | 4.00 |
| Accuracy | 10 | 4.30 |
| Relevance | 10 | 4.20 |

### Round: audit (30 AI outputs)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 30 | 4.57 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 30 | 4.57 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 30 | 4.50 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 10 | 4.30 | Strongly Agree (Highly Acceptable) | yes |
| **AOQS** | 100 | 4.52 | Strongly Agree (Highly Acceptable) | yes |

**Accepted.**

## 4.11 Diagnostic error log and practice

Total recorded misconception occurrences: 945.

| Misconception | Connective | f | % |
| --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | negation | 73 | 7.7 |
| `NEG_FALSE_NOT_INVERTED` | negation | 81 | 8.6 |
| `AND_ALL_TRUE_REJECTED` | conjunction | 61 | 6.5 |
| `AND_FALSE_OPERAND_ACCEPTED` | conjunction | 63 | 6.7 |
| `OR_TRUE_OPERAND_REJECTED` | disjunction | 61 | 6.5 |
| `OR_ALL_FALSE_ACCEPTED` | disjunction | 63 | 6.7 |
| `IMP_TRUE_CASE_REJECTED` | implication | 138 | 14.6 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | implication | 136 | 14.4 |
| `IFF_MATCH_REJECTED` | biconditional | 136 | 14.4 |
| `IFF_MISMATCH_ACCEPTED` | biconditional | 133 | 14.1 |

| Connective | f | % |
| --- | --- | --- |
| Negation | 154 | 16.3 |
| Conjunction | 124 | 13.1 |
| Disjunction | 124 | 13.1 |
| Implication | 274 | 29.0 |
| Biconditional | 269 | 28.5 |

| Per participant | n | Mean | SD | Median | Min | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Time on task (minutes, reconstructed sessions) | 33 | 164.34 | 14.43 | 165.20 | 132.00 | 188.70 |
| Practice items attempted | 33 | 73.76 | 19.46 | 72.00 | 46.00 | 113.00 |
| Distinct practice exercises | 33 | 50.58 | 14.44 | 47.00 | 30.00 | 85.00 |

Remediation episodes (remediation-v2):

| Misconception | Opened | Resolved | Needs support | Resolution rate | Median attempts to resolve |
| --- | --- | --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | 8 | 7 | 1 | 87.5% | 6.0 |
| `NEG_FALSE_NOT_INVERTED` | 10 | 5 | 4 | 50.0% | 4.0 |
| `AND_ALL_TRUE_REJECTED` | 2 | 1 | 0 | 50.0% | 4.0 |
| `AND_FALSE_OPERAND_ACCEPTED` | 5 | 4 | 1 | 80.0% | 5.5 |
| `OR_TRUE_OPERAND_REJECTED` | 3 | 2 | 0 | 66.7% | 5.5 |
| `OR_ALL_FALSE_ACCEPTED` | 4 | 3 | 1 | 75.0% | 6.0 |
| `IMP_TRUE_CASE_REJECTED` | 20 | 17 | 2 | 85.0% | 6.0 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | 17 | 10 | 2 | 58.8% | 3.0 |
| `IFF_MATCH_REJECTED` | 11 | 10 | 0 | 90.9% | 5.0 |
| `IFF_MISMATCH_ACCEPTED` | 9 | 7 | 1 | 77.8% | 7.0 |

## 4.12 Test-taking effort and answer patterns

Response Time Effort (Wise & Kong, 2005): a response is a rapid guess when its active time is under 3 s plus 1 s per intermediate step of the item. RTE is the share of a participant's timed items answered at or above that threshold; RTE < 0.90 on either test is flagged. A test whose answers are all the same or strictly alternating is flagged too. Response time = active time with the question on screen.

|  | n |
| --- | --- |
| Participants with timing | 33 |
| Item thresholds (3 s + 1 s per step) | 3 s, 4 s, 5 s |
| **Flagged participants** | **3** |

| Participant | Pre-test RTE | Post-test RTE | Reasons |
| --- | --- | --- | --- |
| S-b9d820923b74 | 1.00 | 0.67 | posttest RTE < 0.90 |
| S-c25fe4b0bc2e | 1.00 | 0.67 | posttest RTE < 0.90 |
| S-febdded9fabd | 1.00 | 1.00 | posttest all answers the same |

### Pre/post results excluding flagged participants (3 excluded; 29 paired)

The same analyses as 4.2-4.6 and 4.8, without the flagged participants. Compare with the results for all participants above.

#### 4.2x Normality (Shapiro-Wilk) (excluding flagged participants)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 29 | 0.960 | .322 | yes |
| Post-test % | 29 | 0.953 | .222 | yes |
| Gain (post - pre) | 29 | 0.861 | .001 | no |

#### 4.3x Pre-test and post-test (excluding flagged participants)

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 29 | 47.82 | 23.10 | 46.67 |
| Post-test | 29 | 63.22 | 20.90 | 60.00 |
| Gain (points) | 29 | 15.40 | 14.27 | 13.33 |

**Test:** Wilcoxon signed-rank, chosen because the gains were not normally distributed. T = 44.0 (T+ = 391.0, T- = 44.0), z = 3.744, p < .001, r = 0.80.

Mean gain 15.40 points, 95% CI [9.98, 20.83].

#### 4.4x Normalized gain (Hake) (excluding flagged participants)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.295 | low |
| Mean of individual g (n = 29; 0 excluded with pre = 100%) | 0.289 | low |

#### 4.5x Mastery gain per connective (3 items each; descriptive) (excluding flagged participants)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 3 | 59.77 (34.94) | 56.32 (32.25) | -3.45 (42.11) | -0.086 (low) |
| Conjunction | 3 | 48.28 (31.61) | 70.11 (24.14) | 21.84 (37.03) | 0.422 (medium) |
| Disjunction | 3 | 51.72 (28.99) | 71.26 (29.17) | 19.54 (33.94) | 0.405 (medium) |
| Implication | 3 | 42.53 (30.73) | 56.32 (36.84) | 13.79 (41.32) | 0.240 (low) |
| Biconditional | 3 | 36.78 (32.54) | 62.07 (33.00) | 25.29 (35.25) | 0.400 (medium) |

Descriptive only: with 3 items per connective, scores move in steps of 33.3 points, too coarse for per-connective significance tests.

**Per level (descriptive), beside the totals:** correct answers M (SD) out of the items at each level, and the percentage.

| Level | Items | Pre correct M (SD) | Post correct M (SD) | Pre % M (SD) | Post % M (SD) | Gain M (SD) |
| --- | --- | --- | --- | --- | --- | --- |
| Level 2 | 10 | 5.38 (2.58) | 7.03 (2.21) | 53.79 (25.83) | 70.34 (22.12) | 16.55 (15.42) |
| Level 3 | 5 | 1.79 (1.35) | 2.45 (1.45) | 35.86 (26.93) | 48.97 (29.07) | 13.10 (25.79) |
| Total | 15 |  |  | 47.82 (23.10) | 63.22 (20.90) | 15.40 (14.27) |

No significance tests per level: the levels are descriptive; the pre/post test above uses the total.

#### 4.6x Reliability of the mastery test (KR-20) (excluding flagged participants)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 30 | 15 | 0.757 | acceptable |
| Posttest | 29 | 15 | 0.711 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

#### 4.8x Mastery gain and critical thinking transfer (Objective 5) (excluding flagged participants)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.876 | .006 | no |
| CTA % | 0.974 | .743 | yes |

**Spearman rho** = 0.111, p = .599, n = 25. Spearman is used because at least one variable is not normally distributed.

## Method notes

- Shapiro-Wilk: Royston (1995) AS R94, ported from R's `swilk.c`. p >= .05 is treated as normal.
- Pre/post: if the gains are normal, a two-tailed paired t-test with Cohen's d = mean gain / SD of gains (0.20 small, 0.50 medium, 0.80 large). Otherwise a Wilcoxon signed-rank test as in R: zero differences dropped, exact distribution when n < 50 with no ties and no zeros, otherwise the normal approximation with tie and continuity correction. The effect size is the matched-pairs rank-biserial r = (T+ - T-)/(T+ + T-).
- Hake: class-average g from mean pre % and mean post %; individual g excludes pre = 100%. High >= 0.70, medium 0.30-0.69, low < 0.30.
- CTA: ordered multiple choice, scored automatically from the chosen options' levels with the system's rubric code; Cronbach's alpha over the 12 items; rapid guess < 5 s, flag CTA RTE < 0.90 or one displayed position on all 12 answers; results reported with and without CTA-flagged participants.
- Objective 5: Pearson r if both variables pass Shapiro-Wilk, otherwise Spearman rho (t-distribution p, as SciPy).
- Questionnaires: weighted mean = mean of all responses for the item, sub-characteristic or dimension, rounded to 2 decimals, then Table 3-9.
