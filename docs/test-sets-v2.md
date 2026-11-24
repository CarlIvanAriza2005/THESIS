# Formal tests v2: 25 items per form

Author decision, 2026-11-23: extend the pre-test and post-test from 10 to 25 items (five per root connective) so per-connective scores take six values (0, 20, 40, 60, 80, 100%) rather than three, and so a per-connective significance test is defensible.

## Composition

- Positions 1–10: the published `pretest-v1` / `posttest-v1` items, unchanged and in the same order (all Level 2).
- Positions 11–25: fifteen Level 3 items from `backend/src/config/test-items-v2.js`, three per root connective, in a different fixed order on each form.
- Level 2 cannot supply more items: with two variables there are only ten non-degenerate meanings, and the v1 items already use nine.
- Each new item appears on both forms with the same formula and the same root case (for example, the counterexample row of an implication) under a different assignment. No formula-and-assignment pair appears on both forms.
- No new item is identical or logically equivalent to any practice template or to another test item, so adviser decision C1 excludes no additional template. The template catalog stays at 178 items (`docs/remediation-supply-report.md`; overlap detail in `docs/test-overlap-report.md`).
- Load per form: 25 final answers and 37 intermediate steps.

`tests/unit/test-items-v2.test.js` enforces every rule above.

## Publishing

1. `npm run migrate` (migration 011 adds `test_sets.retired_at`).
2. Dry run: `node --env-file=.env scripts/publish-test-sets-v2.js`. Read-only; prints both forms without answers.
3. Write: add `--write`. Inserts 30 exercise rows (version `test-item-l3-v1`) and their reservations, creates `pretest-v2` and `posttest-v2`, and retires both v1 sets. If v1 sets already have sessions (functional tests), the script refuses until `--allow-v1-sessions` confirms they are not participant data. Records the sets in `docs/published-test-sets-v2.json`.

A retired set is hidden from `GET /tests/sets` and cannot be newly started. Sessions already on it still resume and keep their results. Nothing is deleted.

## Review

Both forms approved by the thesis adviser, Joanna Victoria Saga Pitao, on 2026-11-24 via chat, as reported by the author. This is adviser approval, not expert review; no item is marked expert-reviewed.

Published on local `thesis_dev` on 2026-11-24 (`docs/published-test-sets-v2.json`).

Reviewers (adopted design, manuscript tracked changes, 2026-11-24): the thesis adviser does the content review of the tests, and her approval above is that review. There is no CVI; the three IT experts answer only the ISO/IEC 25010 expert questionnaire.

Still pending: a pilot with 10 students for internal consistency (KR-20).

Administration: one supervised session. The pre-test comes first, then practice, then the post-test immediately after, with no minimum gap. The post-test unlocks only once the student has submitted the pre-test.

Details: `backend/decisions-and-tasks.md`, "Test sets v2: approval record".
