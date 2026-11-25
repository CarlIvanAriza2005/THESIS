# Chapter 4 results (SYNTHETIC DEMO)

> **SYNTHETIC DATA: 35 invented accounts from scripts/generate-fake-study-data.js (seed chapter4-demo), with an invented questionnaire map. These are not study results and must not be cited.**

Generated 2026-11-25 by `backend/scripts/analyze-study.js` (read-only). Every number is also in the JSON file. Inputs: export, questionnaire, questionnaireMap, aiRatings.

## 4.1 Respondents and data completeness

|  | n |
| --- | --- |
| Accounts in the export | 35 |
| Test accounts excluded | 2 |
| Participants analysed | 33 |
| Took the pre-test (pretest-v4, 20 items) | 33 |
| Took the post-test (posttest-v4, 20 items) | 32 |
| Pre-test and post-test (paired) | 32 |
| CTA submitted (scored automatically) | 30 |
| **Complete datasets** (pre-test, post-test, CTA; target 30) | **30** |
| Student questionnaire responses | 30 |

**Attrition** (participants missing an instrument):

| Participant | Missing |
| --- | --- |
| S-00fe3e9abc84 | post-test, CTA |
| S-4b9f9de9d1fc | CTA |
| S-679cb3bf2630 | CTA |

## 4.2 Normality (Shapiro-Wilk)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 32 | 0.953 | .174 | yes |
| Post-test % | 32 | 0.973 | .584 | yes |
| Gain (post - pre) | 32 | 0.970 | .510 | yes |

## 4.3 Pre-test and post-test

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 32 | 42.34 | 18.96 | 42.50 |
| Post-test | 32 | 55.94 | 19.57 | 55.00 |
| Gain (points) | 32 | 13.59 | 16.91 | 12.50 |

**Test:** paired t-test, chosen because the gains were normally distributed. t(31) = 4.548, p < .001, d = 0.80 (large).

Mean gain 13.59 points, 95% CI [7.50, 19.69].

## 4.4 Normalized gain (Hake)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.236 | low |
| Mean of individual g (n = 32; 0 excluded with pre = 100%) | 0.204 | low |

## 4.5 Mastery gain per connective (4 items each; descriptive)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 4 | 49.22 (26.55) | 58.59 (25.88) | 9.38 (30.95) | 0.185 (low) |
| Conjunction | 4 | 42.19 (27.27) | 52.34 (26.46) | 10.16 (32.91) | 0.176 (low) |
| Disjunction | 4 | 43.75 (31.11) | 62.50 (26.18) | 18.75 (29.10) | 0.333 (medium) |
| Implication | 4 | 45.31 (26.52) | 48.44 (26.89) | 3.13 (34.64) | 0.057 (low) |
| Biconditional | 4 | 31.25 (25.40) | 57.81 (25.74) | 26.56 (26.13) | 0.386 (medium) |

Descriptive only: with 4 items per connective, scores move in steps of 25.0 points, too coarse for per-connective significance tests.

**Per level (descriptive), beside the totals:** correct answers M (SD) out of the items at each level, and the percentage.

| Level | Items | Pre correct M (SD) | Post correct M (SD) | Pre % M (SD) | Post % M (SD) | Gain M (SD) |
| --- | --- | --- | --- | --- | --- | --- |
| Level 2 | 15 | 7.34 (3.04) | 9.25 (3.05) | 48.96 (20.29) | 61.67 (20.32) | 12.71 (17.30) |
| Level 3 | 5 | 1.13 (1.16) | 1.94 (1.08) | 22.50 (23.14) | 38.75 (21.52) | 16.25 (25.62) |
| Total | 20 |  |  | 42.34 (18.96) | 55.94 (19.57) | 13.59 (16.91) |

No significance tests per level: the levels are descriptive; the pre/post test above uses the total.

## 4.6 Reliability of the mastery test (KR-20)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 33 | 20 | 0.711 | acceptable |
| Posttest | 32 | 20 | 0.737 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

## 4.7 Critical Thinking Transfer (CTA)

Ordered multiple choice, scored automatically: each answer is the rubric level (1-4) of the chosen option for its criterion; the existing rubric code totals the 12 levels (raw 12-48). There are no raters, so no inter-rater reliability.

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 30; mean 66.67%, SD 12.29, median 66.67.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 3 | 10.0 |
| Moderate | 70-84 | 6 | 20.0 |
| Partial | 55-69 | 17 | 56.7 |
| Minimal | below 55 | 4 | 13.3 |

Instrument review status of the scored attempts: author-reviewed 30; 0 attempt(s) incomplete.

| Reliability over the 12 CTA items | Value |
| --- | --- |
| Items (k) | 12 |
| Complete attempts (n) | 30 |
| Cronbach's alpha | 0.600 (below 0.70) |

**CTA effort screening:** a response under 5 s is a rapid guess; a participant is flagged when CTA RTE < 0.90 or the same displayed position was chosen on all 12 questions. Flagged: 2.

| Participant | CTA RTE | Reasons |
| --- | --- | --- |
| S-4c0872024828 | 1.00 | CTA: same displayed position on all 12 questions |
| S-06d11cbd6583 | 0.67 | CTA RTE < 0.90 |

### CTA excluding CTA-flagged participants (2 excluded)

CTA% = (raw - 12) / 36 x 100 for raw totals 12-48. n = 28; mean 67.66%, SD 12.10, median 66.67.

| Band | Range | f | % |
| --- | --- | --- | --- |
| High Transfer | 85-100 | 3 | 10.7 |
| Moderate | 70-84 | 6 | 21.4 |
| Partial | 55-69 | 16 | 57.1 |
| Minimal | below 55 | 3 | 10.7 |

## 4.8 Mastery gain and critical thinking transfer (Objective 5)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.970 | .546 | yes |
| CTA % | 0.975 | .669 | yes |

**Pearson r** = 0.126, p = .508, n = 30.

## 4.9 ISO/IEC 25010 questionnaires

### Student respondents (n = 30)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 450 | 4.15 | Agree | Acceptable |
| Usability | 450 | 4.15 | Agree | Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 150 | 4.07 | Agree | Acceptable |
| Functional correctness | 150 | 4.25 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 150 | 4.13 | Agree | Acceptable |
| Learnability | 150 | 4.12 | Agree | Acceptable |
| Operability | 150 | 4.11 | Agree | Acceptable |
| User interface aesthetics | 150 | 4.21 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| A1 | 30 | 4.17 | Agree | Acceptable |
| A2 | 30 | 4.07 | Agree | Acceptable |
| A3 | 30 | 4.00 | Agree | Acceptable |
| A4 | 30 | 3.97 | Agree | Acceptable |
| A5 | 30 | 4.17 | Agree | Acceptable |
| A6 | 30 | 4.20 | Agree | Acceptable |
| A7 | 30 | 4.20 | Agree | Acceptable |
| A8 | 30 | 4.47 | Strongly Agree | Highly Acceptable |
| A9 | 30 | 4.20 | Agree | Acceptable |
| A10 | 30 | 4.17 | Agree | Acceptable |
| A11 | 30 | 3.77 | Agree | Acceptable |
| A12 | 30 | 4.27 | Strongly Agree | Highly Acceptable |
| A13 | 30 | 4.30 | Strongly Agree | Highly Acceptable |
| A14 | 30 | 4.20 | Agree | Acceptable |
| A15 | 30 | 4.13 | Agree | Acceptable |
| A16 | 30 | 4.13 | Agree | Acceptable |
| A17 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A18 | 30 | 3.77 | Agree | Acceptable |
| A19 | 30 | 4.40 | Strongly Agree | Highly Acceptable |
| A20 | 30 | 4.07 | Agree | Acceptable |
| A21 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A22 | 30 | 4.23 | Strongly Agree | Highly Acceptable |
| A23 | 30 | 4.10 | Agree | Acceptable |
| A24 | 30 | 4.13 | Agree | Acceptable |
| A25 | 30 | 3.83 | Agree | Acceptable |
| A26 | 30 | 4.40 | Strongly Agree | Highly Acceptable |
| A27 | 30 | 4.43 | Strongly Agree | Highly Acceptable |
| A28 | 30 | 4.00 | Agree | Acceptable |
| A29 | 30 | 4.13 | Agree | Acceptable |
| A30 | 30 | 4.10 | Agree | Acceptable |

### Expert respondents (n = 3)

| Dimension | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional Suitability | 45 | 4.31 | Strongly Agree | Highly Acceptable |
| Performance Efficiency | 30 | 4.20 | Agree | Acceptable |
| Usability | 45 | 4.00 | Agree | Acceptable |
| Security | 30 | 4.43 | Strongly Agree | Highly Acceptable |
| AI Feature Quality | 30 | 4.30 | Strongly Agree | Highly Acceptable |

| Sub-characteristic | Responses | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| Functional completeness | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| Functional correctness | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| Functional appropriateness | 15 | 4.40 | Strongly Agree | Highly Acceptable |
| Time behaviour | 15 | 4.13 | Agree | Acceptable |
| Resource utilization | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| Learnability | 15 | 4.20 | Agree | Acceptable |
| Operability | 15 | 3.87 | Agree | Acceptable |
| User interface aesthetics | 15 | 3.93 | Agree | Acceptable |
| Confidentiality | 15 | 4.67 | Strongly Agree | Highly Acceptable |
| Integrity | 15 | 4.20 | Agree | Acceptable |
| AI feedback accuracy | 15 | 4.27 | Strongly Agree | Highly Acceptable |
| AI exercise correctness and variety | 15 | 4.33 | Strongly Agree | Highly Acceptable |

| Item | n | Weighted mean | Verbal interpretation | Qualitative description |
| --- | --- | --- | --- | --- |
| B1 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B2 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B3 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B4 | 3 | 3.67 | Agree | Acceptable |
| B5 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B6 | 3 | 4.00 | Agree | Acceptable |
| B7 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B8 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B9 | 3 | 4.00 | Agree | Acceptable |
| B10 | 3 | 4.00 | Agree | Acceptable |
| B11 | 3 | 3.67 | Agree | Acceptable |
| B12 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B13 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B14 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B15 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B16 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B17 | 3 | 4.00 | Agree | Acceptable |
| B18 | 3 | 3.67 | Agree | Acceptable |
| B19 | 3 | 4.00 | Agree | Acceptable |
| B20 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B21 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B22 | 3 | 4.00 | Agree | Acceptable |
| B23 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B24 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B25 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B26 | 3 | 3.67 | Agree | Acceptable |
| B27 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B28 | 3 | 4.00 | Agree | Acceptable |
| B29 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B30 | 3 | 4.00 | Agree | Acceptable |
| B31 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B32 | 3 | 3.33 | Moderately Agree | Moderately Acceptable |
| B33 | 3 | 3.67 | Agree | Acceptable |
| B34 | 3 | 4.00 | Agree | Acceptable |
| B35 | 3 | 4.00 | Agree | Acceptable |
| B36 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B37 | 3 | 4.00 | Agree | Acceptable |
| B38 | 3 | 4.00 | Agree | Acceptable |
| B39 | 3 | 3.00 | Moderately Agree | Moderately Acceptable |
| B40 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B41 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B42 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B43 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B44 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B45 | 3 | 5.00 | Strongly Agree | Highly Acceptable |
| B46 | 3 | 3.67 | Agree | Acceptable |
| B47 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B48 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B49 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B50 | 3 | 4.00 | Agree | Acceptable |
| B51 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B52 | 3 | 4.00 | Agree | Acceptable |
| B53 | 3 | 4.00 | Agree | Acceptable |
| B54 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B55 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B56 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B57 | 3 | 4.33 | Strongly Agree | Highly Acceptable |
| B58 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B59 | 3 | 4.67 | Strongly Agree | Highly Acceptable |
| B60 | 3 | 3.67 | Agree | Acceptable |

### Reliability (student questionnaire, study sample, Cronbach's alpha per dimension)

| Questionnaire | Dimension | Items | Complete responses | Alpha | Interpretation |
| --- | --- | --- | --- | --- | --- |
| Student | Functional Suitability | 15 | 30 | 0.769 | acceptable |
| Student | Usability | 15 | 30 | 0.861 | good |

Alpha uses the student respondents' complete responses (listwise). 0.70 acceptable, 0.80 good. The expert questionnaire (three IT experts) is reported with weighted means only.

## 4.10 AI Output Quality

One rater (the thesis adviser): no kappa. Each criterion and the overall AOQS must reach 4.00.

### Round: pre-deployment (60 AI outputs, 10 fallback explanations for comparison)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 60 | 4.30 | Strongly Agree (Highly Acceptable) | yes |
| Accuracy | 60 | 4.42 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 60 | 4.55 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 30 | 3.93 | Agree (Acceptable) | no |
| **AOQS** | 210 | 4.35 | Strongly Agree (Highly Acceptable) | yes |

**Not accepted.** Below 4.00: variety.

| Fallback explanations (comparison) | Ratings | Mean |
| --- | --- | --- |
| Clarity | 10 | 4.10 |
| Accuracy | 10 | 4.10 |
| Relevance | 10 | 4.70 |

### Round: audit (30 AI outputs)

| Criterion | Ratings | Mean | Interpretation (Table 3-9) | Reaches 4.00 |
| --- | --- | --- | --- | --- |
| Clarity | 30 | 4.17 | Agree (Acceptable) | yes |
| Accuracy | 30 | 4.53 | Strongly Agree (Highly Acceptable) | yes |
| Relevance | 30 | 4.47 | Strongly Agree (Highly Acceptable) | yes |
| Variety | 10 | 4.20 | Agree (Acceptable) | yes |
| **AOQS** | 100 | 4.37 | Strongly Agree (Highly Acceptable) | yes |

**Accepted.**

## 4.11 Diagnostic error log and practice

Total recorded misconception occurrences: 932.

| Misconception | Connective | f | % |
| --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | negation | 67 | 7.2 |
| `NEG_FALSE_NOT_INVERTED` | negation | 54 | 5.8 |
| `AND_ALL_TRUE_REJECTED` | conjunction | 58 | 6.2 |
| `AND_FALSE_OPERAND_ACCEPTED` | conjunction | 63 | 6.8 |
| `OR_TRUE_OPERAND_REJECTED` | disjunction | 68 | 7.3 |
| `OR_ALL_FALSE_ACCEPTED` | disjunction | 66 | 7.1 |
| `IMP_TRUE_CASE_REJECTED` | implication | 135 | 14.5 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | implication | 136 | 14.6 |
| `IFF_MATCH_REJECTED` | biconditional | 148 | 15.9 |
| `IFF_MISMATCH_ACCEPTED` | biconditional | 137 | 14.7 |

| Connective | f | % |
| --- | --- | --- |
| Negation | 121 | 13.0 |
| Conjunction | 121 | 13.0 |
| Disjunction | 134 | 14.4 |
| Implication | 271 | 29.1 |
| Biconditional | 285 | 30.6 |

| Per participant | n | Mean | SD | Median | Min | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Time on task (minutes, reconstructed sessions) | 33 | 164.10 | 13.76 | 163.10 | 138.00 | 186.80 |
| Practice items attempted | 33 | 77.64 | 19.92 | 77.00 | 45.00 | 110.00 |
| Distinct practice exercises | 33 | 53.06 | 15.48 | 49.00 | 28.00 | 81.00 |

Remediation episodes (remediation-v2):

| Misconception | Opened | Resolved | Needs support | Resolution rate | Median attempts to resolve |
| --- | --- | --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | 4 | 2 | 1 | 50.0% | 7.0 |
| `NEG_FALSE_NOT_INVERTED` | 2 | 0 | 1 | 0.0% | n/a |
| `AND_ALL_TRUE_REJECTED` | 1 | 0 | 1 | 0.0% | n/a |
| `AND_FALSE_OPERAND_ACCEPTED` | 5 | 2 | 1 | 40.0% | 7.5 |
| `OR_TRUE_OPERAND_REJECTED` | 3 | 1 | 0 | 33.3% | 8.0 |
| `OR_ALL_FALSE_ACCEPTED` | 3 | 3 | 0 | 100.0% | 5.0 |
| `IMP_TRUE_CASE_REJECTED` | 21 | 18 | 1 | 85.7% | 6.0 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | 18 | 11 | 3 | 61.1% | 7.0 |
| `IFF_MATCH_REJECTED` | 17 | 11 | 4 | 64.7% | 6.0 |
| `IFF_MISMATCH_ACCEPTED` | 13 | 9 | 2 | 69.2% | 6.0 |

## 4.12 Test-taking effort and answer patterns

Response Time Effort (Wise & Kong, 2005): a response is a rapid guess when its active time is under 3 s plus 1 s per intermediate step of the item. RTE is the share of a participant's timed items answered at or above that threshold; RTE < 0.90 on either test is flagged. A test whose answers are all the same or strictly alternating is flagged too. Response time = active time with the question on screen.

|  | n |
| --- | --- |
| Participants with timing | 33 |
| Item thresholds (3 s + 1 s per step) | 3 s, 4 s, 5 s |
| **Flagged participants** | **3** |

| Participant | Pre-test RTE | Post-test RTE | Reasons |
| --- | --- | --- | --- |
| S-66d2d3437338 | 1.00 | 0.75 | posttest RTE < 0.90 |
| S-7cdcf576da5d | 1.00 | 1.00 | posttest all answers the same |
| S-d53e254d807f | 1.00 | 0.75 | posttest RTE < 0.90 |

### Pre/post results excluding flagged participants (3 excluded; 29 paired)

The same analyses as 4.2-4.6 and 4.8, without the flagged participants. Compare with the results for all participants above.

#### 4.2x Normality (Shapiro-Wilk) (excluding flagged participants)

| Variable | n | W | p | Normal (p >= .05) |
| --- | --- | --- | --- | --- |
| Pre-test % | 29 | 0.952 | .202 | yes |
| Post-test % | 29 | 0.983 | .897 | yes |
| Gain (post - pre) | 29 | 0.944 | .128 | yes |

#### 4.3x Pre-test and post-test (excluding flagged participants)

| Measure | n | Mean % | SD | Median |
| --- | --- | --- | --- | --- |
| Pre-test | 29 | 43.62 | 18.17 | 45.00 |
| Post-test | 29 | 56.38 | 18.89 | 55.00 |
| Gain (points) | 29 | 12.76 | 16.51 | 10.00 |

**Test:** paired t-test, chosen because the gains were normally distributed. t(28) = 4.162, p < .001, d = 0.77 (medium).

Mean gain 12.76 points, 95% CI [6.48, 19.04].

#### 4.4x Normalized gain (Hake) (excluding flagged participants)

| Measure | g | Level |
| --- | --- | --- |
| Class-average g (from mean pre % and mean post %) | 0.226 | low |
| Mean of individual g (n = 29; 0 excluded with pre = 100%) | 0.190 | low |

#### 4.5x Mastery gain per connective (4 items each; descriptive) (excluding flagged participants)

| Connective | Items | Pre % M (SD) | Post % M (SD) | Gain M (SD) | Hake g |
| --- | --- | --- | --- | --- | --- |
| Negation | 4 | 50.86 (27.13) | 58.62 (26.11) | 7.76 (31.41) | 0.158 (low) |
| Conjunction | 4 | 42.24 (28.43) | 52.59 (24.41) | 10.34 (31.71) | 0.179 (low) |
| Disjunction | 4 | 44.83 (28.64) | 62.07 (26.41) | 17.24 (29.20) | 0.313 (medium) |
| Implication | 4 | 46.55 (25.64) | 47.41 (27.01) | 0.86 (33.73) | 0.016 (low) |
| Biconditional | 4 | 33.62 (25.25) | 61.21 (23.70) | 27.59 (27.01) | 0.416 (medium) |

Descriptive only: with 4 items per connective, scores move in steps of 25.0 points, too coarse for per-connective significance tests.

**Per level (descriptive), beside the totals:** correct answers M (SD) out of the items at each level, and the percentage.

| Level | Items | Pre correct M (SD) | Post correct M (SD) | Pre % M (SD) | Post % M (SD) | Gain M (SD) |
| --- | --- | --- | --- | --- | --- | --- |
| Level 2 | 15 | 7.59 (2.87) | 9.31 (2.97) | 50.57 (19.15) | 62.07 (19.77) | 11.49 (16.89) |
| Level 3 | 5 | 1.14 (1.19) | 1.97 (1.05) | 22.76 (23.74) | 39.31 (21.03) | 16.55 (25.67) |
| Total | 20 |  |  | 43.62 (18.17) | 56.38 (18.89) | 12.76 (16.51) |

No significance tests per level: the levels are descriptive; the pre/post test above uses the total.

#### 4.6x Reliability of the mastery test (KR-20) (excluding flagged participants)

| Form | n | Items | KR-20 | Interpretation |
| --- | --- | --- | --- | --- |
| Pretest | 30 | 20 | 0.679 | below 0.70 |
| Posttest | 29 | 20 | 0.720 | acceptable |

KR-20 uses the population variance of total scores, so it equals Cronbach's alpha on the same 0/1 data. 0.70 acceptable, 0.80 good.

#### 4.8x Mastery gain and critical thinking transfer (Objective 5) (excluding flagged participants)

| Variable | W | p | Normal |
| --- | --- | --- | --- |
| Gain (points) | 0.953 | .294 | yes |
| CTA % | 0.964 | .509 | yes |

**Pearson r** = 0.316, p = .123, n = 25.

## Method notes

- Shapiro-Wilk: Royston (1995) AS R94, ported from R's `swilk.c`. p >= .05 is treated as normal.
- Pre/post: if the gains are normal, a two-tailed paired t-test with Cohen's d = mean gain / SD of gains (0.20 small, 0.50 medium, 0.80 large). Otherwise a Wilcoxon signed-rank test as in R: zero differences dropped, exact distribution when n < 50 with no ties and no zeros, otherwise the normal approximation with tie and continuity correction. The effect size is the matched-pairs rank-biserial r = (T+ - T-)/(T+ + T-).
- Hake: class-average g from mean pre % and mean post %; individual g excludes pre = 100%. High >= 0.70, medium 0.30-0.69, low < 0.30.
- CTA: ordered multiple choice, scored automatically from the chosen options' levels with the system's rubric code; Cronbach's alpha over the 12 items; rapid guess < 5 s, flag CTA RTE < 0.90 or one displayed position on all 12 answers; results reported with and without CTA-flagged participants.
- Objective 5: Pearson r if both variables pass Shapiro-Wilk, otherwise Spearman rho (t-distribution p, as SciPy).
- Questionnaires: weighted mean = mean of all responses for the item, sub-characteristic or dimension, rounded to 2 decimals, then Table 3-9.
