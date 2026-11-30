# Formal tests v6: 20 items per form

On 2026-11-26 the author decided to bring the tests from 15 items per form back to 20. The v6 forms are the v4 forms (`docs/test-sets-v4.md`), item for item and in the same order, published under new set IDs (`pretest-v6`, `posttest-v6`) because v4 is retired and published sets are never edited or reused.

v6 supersedes v5 (`docs/test-sets-v5.md`). v5 stays exactly as published, retired; no published set was edited.

## Forms

- **Positions 1–10:** the ten v1 items, unchanged, with the same exercise IDs (`docs/published-test-sets.json`).
- **Positions 11–15:** the five Level 2 items from `backend/src/config/test-items-v3.js` (neg-l2, and-l2, or-l2, imp-l2, iff-l2). v5 dropped these and v6 restores them.
- **Positions 16–20:** five Level 3 items from `backend/src/config/test-items-v2.js`, in the v4 order: neg-t1, and-t1, or-t1, imp-t1 and **iff-t2**.

v6 uses iff-t2, as v4 did, not v5's iff-t1. With iff-t1, each form would have 11 true answers out of 20, which breaks the 10-of-20 balance.

Each form has four items per operation, 15 at Level 2 and 5 at Level 3, and 10 true answers out of 20. No formula-and-value pair is on both forms. Every item was already in the C1 protected set, so no practice item became newly excluded. Publishing created no new exercise rows and no new reservations.

Published with `node --env-file=.env scripts/publish-test-sets-v6.js --write --allow-retired-sessions`, recorded in `docs/published-test-sets-v6.json`. On local `thesis_dev` (2026-11-26) this retired `pretest-v5` (16 sessions, 15 submitted) and `posttest-v5` (3 submitted). Production has not been published.

## Earlier 15-item results

Results from the earlier 15-item forms (v5, and v3) are **not rescored or edited**: the stored answers and the raw `correct` / `total` stay as they are. The results endpoint adds a display-only `converted` field (`backend/src/domain/test-score.js`): the raw score converted in proportion to 20, with one decimal place (12/15 → 16/20, 13/15 → 17.3/20). It is `null` for a 20-item test. The results screen shows the converted score with the raw score under it ("Converted from 12 / 15: your test had 15 questions…").

The converted value is never used in the analysis. The study analysis works from per-item responses and percentages, and the admin dashboard shows percentages.

## Converted scores in the statistics (author decision 2026-11-29, adviser-approved)

The admin dashboard (and `scripts/analyze-study.js --include-converted`) counts a participant who has no session on the study form of a kind on their latest session of that kind on an earlier version (v3, v5), as a percentage: the same share correct, i.e. converted to the 20-item form by proportion (11/15 counts as 73.3%). Those sessions are listed in the report (section 4.1) and on the Summary page, and are left out of the per-level results and KR-20, which need the study form's own items. Once the participant completes the v6 form (below), the v6 session is used instead.

## Completing v6 from an earlier version (carry-over, migration 017; author decision 2026-11-29, adviser-approved)

A student who submitted a test on v3 or v5 and starts the v6 test of the same kind keeps their earlier answers to the questions both forms share and answers only the new ones. v3 shares all 15 items with v6 (v6 positions 1-15), so 5 are new; v5 shares 14 (v6 positions 1-10 and four of 16-20), so 6 are new. The earlier answers are copied unchanged (answer, diagnostic, rule version) into the v6 session at submit, each marked with the session it came from (`test_responses.carried_from_session`; `carried` in test-items.csv). Timing exists only for the questions answered in the new session. The earlier session is never changed.

**Post-test only (author decision 2026-11-29).** The pre-test is taken once, before the intervention. A student who submitted a pre-test on any version is not offered and cannot start another pre-test (409 `PRETEST_DONE`); their first pre-test stays their pre-test and is counted converted to v6 (above). Carry-over therefore applies to the post-test: Student1 answers 5 new post-test questions, Students 2-4 six each; Student5's post-test is already a full v6 test. Student4's v6 post-test, opened on 2026-11-27 before migration 017, was given its carry-over on 2026-11-29 (14 of 20 carried, 6 new); answers kept in the browser for the full-length version are not reused (a carried session keeps its own slot).

With converted scores included, the analysis uses each student's first pre-test (lowest version); a later pre-test on a newer version is listed as another form and not analysed. Student1 took a full v6 pre-test on 2026-11-27, after their post-test; it is not used, and their v3 pre-test is.

**Methods note.** For these participants the v6 post-test score combines two sittings (the earlier post-test and the new items); report the number of participants and items affected. Their pre-test is their original pre-intervention test, converted to the 20-item scale by proportion.

Review: no adviser approval of the v6 forms is recorded. The Level 3 items were on the v2 forms the adviser approved on 2026-11-24, as reported by the author. The Level 2 items were added by the author in v3.
