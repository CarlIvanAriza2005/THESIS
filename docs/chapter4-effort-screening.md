# Chapter 4: test-taking effort screening

`scripts/analyze-study.js` screens pre-test and post-test responses for low effort and reports every pre/post result twice: for all participants, and excluding flagged participants (report section 4.12; results JSON `effort` and `excludingFlagged`).

## Export (`scripts/export-remediation-metrics.js`)

- `timings.csv`: per question, `activeMs` (active time with the question on screen, paused while the tab is hidden), `firstAnswerMs`, `answerChanges` (from `test_response_timings`, migration 014; position 1-based like `test-items.csv`).
- `test-flags.csv`: per submitted test, `allSame` (every final answer the same) and `alternating` (strictly alternating), needing at least 3 answers. Computed inside the export transaction; the answers themselves are never exported.
- `--pilot-accounts FILE`: the pilot's emails or student IDs, one per line (`#` comments allowed), matched inside the database; only `students.csv` `pilotAccount=true` leaves. Pilot accounts must have a research-consent record to be in a research export.

## Response Time Effort (Wise & Kong, 2005)

- **Threshold per item (NT10):** 10% of the mean pilot response time for that item, with a floor of 2 seconds; an item without pilot times uses the floor.
- **Solution behaviour:** a response whose time is at or above the item's threshold.
- **RTE:** a participant's share of timed items with solution behaviour on a test. RTE < 0.90 is flagged; a test with no timing gives no RTE and no flag.
- **Pattern flags:** a test whose answers are all the same or strictly alternating.
- A participant is flagged if any of these applies to their pre-test or post-test on the study form.

Pilot accounts are timing reference only: they are not analysed as participants. Implementation: `backend/src/analysis/effort.js`; known-answer tests in `backend/tests/unit/effort.test.js` (thresholds, floor, fallback, RTE including the boundary at exactly the threshold and at exactly 0.90, patterns) and `backend/tests/unit/study-analysis.test.js`.

## What is reported twice

Normality, pre/post test (paired t or Wilcoxon), mean gain with 95% CI, Hake's g, per-connective descriptives, KR-20 per form, and Objective 5 (gain vs CTA): once for all participants (4.2-4.6, 4.8) and once without flagged participants (4.12). The synthetic demo (`docs/analysis-demo/`) includes 5 pilot accounts, two rapid-guessers and one all-same pattern.

## Decisions (author, 2026-11-25)

1. Pilot students are separate from the study participants (the manuscript excludes them from the final respondent group), so they are timing reference only and are not analysed as participants.
2. Pilot students accept the same research consent as everyone else; the export includes them only with a consent record, like every other student.
3. The response time for RTE is the active on-screen time per question (paused while the tab is hidden), the closest available measure to the response time the RTE method uses.
