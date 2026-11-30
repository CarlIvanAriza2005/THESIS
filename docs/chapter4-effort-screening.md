# Chapter 4: test-taking effort screening

`scripts/analyze-study.js` screens pre-test and post-test responses for low effort and reports every pre/post result twice: for all participants, and excluding flagged participants (report section 4.11; results JSON `effort` and `excludingFlagged`).

## Export (`scripts/export-remediation-metrics.js`)

- `timings.csv`: per question, `activeMs` (active time with the question on screen, paused while the tab is hidden), `firstAnswerMs`, `answerChanges` (from `test_response_timings`, migration 014; position 1-based like `test-items.csv`).
- `test-items.csv` gives each item's `steps`: its number of intermediate steps (operations below the root), which sets its threshold. A structural count, not an answer.
- `test-flags.csv`: per submitted test, `allSame` (every final answer the same) and `alternating` (strictly alternating), needing at least 3 answers. Computed inside the export transaction; the answers themselves are never exported.
- `--test-accounts FILE` stays (plus every `e2e-test-` email). There is no pilot input.

## Response Time Effort (Wise & Kong, 2005), rule-based thresholds

- **Threshold per item:** 2 seconds plus 1 second per intermediate step of that item (no steps: 2 s; one step: 3 s; two steps: 4 s). Rationale: about 2 s to read a short formula and give one answer, and about 1 s for each further answer (each intermediate step is answered separately). The base was 3 s until 2026-11-29.
- **Rapid guess:** a response whose active time is under the item's threshold; at or above it is solution behaviour.
- **RTE:** a participant's share of timed items with solution behaviour on a test. RTE < 0.90 on either test is flagged; a test with no timing gives no RTE and no flag.
- **Pattern flags:** a test whose answers are all the same or strictly alternating.
- A participant is flagged if any of these applies to their pre-test or post-test on the study form.

Implementation: `backend/src/analysis/effort.js`. Known-answer tests: `backend/tests/unit/effort.test.js` (2 s / 3 s / 4 s thresholds, a missing step count, RTE 14/15 not flagged and 13/15 flagged, the boundaries at exactly the threshold and at exactly 0.90, untimed responses, patterns) and `backend/tests/unit/study-analysis.test.js`.

## What is reported twice

Normality, pre/post test (paired t or Wilcoxon), mean gain with 95% CI, Hake's g, per-connective descriptives, KR-20 per form, and Objective 5 (gain vs CTA): once for all participants (4.2-4.6, 4.8) and once without flagged participants (4.11). The synthetic demo (`docs/analysis-demo/`) includes two rapid-guessers and one all-same pattern.

## The 15-item v5 forms (author decision changed 2026-11-25)

The thresholds come from each item's `steps` column, so the five Level 3 items at positions 11–15 are covered without any change. ¬((p∧q)∨r) has 2 steps, so its threshold is 5 s; the other four have 1 step each, so theirs is 4 s. KR-20 is computed over all 15 items. The `level` column adds per-level results (Level 2 /10, Level 3 /5), which are descriptive and reported beside the totals. The 20-item v4 forms were superseded the same day.

## CTA effort screening (author decision 2026-11-25)

The CTA, which is now ordered multiple choice, is screened separately:

- The export's `cta_responses.csv` holds seconds per question.
- An answer under 5 s is a rapid guess. CTA RTE is the share of timed answers at 5 s or more.
- A participant is flagged when CTA RTE < 0.90, or when they chose the same displayed position on all 12 questions.

Report 4.7 gives the CTA for all participants and again excluding CTA-flagged participants. The "excluding flagged" Objective 5 run also leaves them out.

The synthetic demo has two CTA-flagged participants:

- one always picks the first displayed option;
- one answers four questions in 2 s.

Details are in `docs/cta-interface.md`.

## Reliability from the study sample

There is no pilot group. KR-20 for each test form, and Cronbach's alpha for each dimension of the student questionnaire (A1-A30), are computed from the study respondents, using complete responses (listwise). The expert questionnaire (B1-B60), answered by three IT experts, is reported with weighted means only: no alpha (author decision 2026-11-25).

## Decisions (author, 2026-11-25)

1. No pilot group: thresholds are rule-based (3 s + 1 s per intermediate step at the time; 2 s + 1 s since 2026-11-29, below), and KR-20 and Cronbach's alpha come from the study sample. This replaces the earlier pilot-based NT10 thresholds.
2. RTE uses the active on-screen time per question (paused while the tab is hidden), the closest available measure to the response time the RTE method uses.
3. Flags as before: RTE < 0.90 on either test, or an all-same / strictly alternating pattern.
4. Three IT experts instead of five; Cronbach's alpha only for the student questionnaire, and the expert questionnaire is reported with weighted means only.

## Decision (author, 2026-11-29): base threshold 2 s

The base threshold is lowered from 3 s to 2 s (2 s + 1 s per intermediate step). 2 s is the time to read a short formula and give one answer; each intermediate step adds an answer and 1 s. The fastest recorded answer on the v6 forms was 1.5 s on a question without steps, and 3.3 s on a two-step question.

On the study data at the time (v6 forms, 21 timed tests), the 3 s base flagged 9 participants and the 2 s base flags 6, all on the pre-test (pre-test RTE 0.35 to 0.80); every post-test passes. The same 6 participants are also flagged with a 1.5 s base (1.5 s to 4 s), and the normative NT10 rule (10% of each item's mean time; Wise & Ma, 2012) flags none, as it is relative to a group that answered the pre-test quickly. Report the rule used, the participants flagged, and the results with and without them (section 4.12).
