# Formal tests v4: 20 items per form

> **Superseded by v5 (author decision changed 2026-11-25):** 15 items per form, the ten v1 items plus five Level 3 items. v4 stays as published, retired. See `docs/test-sets-v5.md`.

On 2026-11-25 the author decided to extend the pre-test and post-test to 20 items per form. Each form keeps the 15 Level 2 items of v3, unchanged at positions 1–15, and adds five Level 3 items reused from `backend/src/config/test-items-v2.js`. There is one Level 3 item per root connective, and each keeps its existing v2 pre-test and post-test values. v4 supersedes v3 (`docs/test-sets-v3.md`).

## Forms

- **Positions 1–15:** `pretest-v3` / `posttest-v3`, unchanged. These are the ten v1 items followed by the five `test-item-l2-v1` items, with the same exercise IDs.
- **Positions 16–20:** the five Level 3 items, version `test-item-l3-v1`, using the same exercise rows as in v2. They are listed in `backend/src/config/test-items-v4.js`:

| ID | Formula | Root case | Pre-test values | Post-test values |
|---|---|---|---|---|
| neg-t1 | ¬((p∧q)∨r) | operand true | p=T, q=T, r=T | p=T, q=T, r=F |
| and-t1 | (p↔q)∧r | all parts true | p=F, q=F, r=T | p=T, q=T, r=T |
| or-t1 | (p↔q)∨r | some part true | p=F, q=T, r=T | p=F, q=F, r=T |
| imp-t1 | (p→q)→r | counterexample | p=T, q=T, r=F | p=F, q=T, r=F |
| iff-t2 | (p↔q)↔r | mismatch | p=F, q=F, r=F | p=T, q=T, r=F |

Order of positions 16–20:
- **Pre-test:** neg-t1, and-t1, or-t1, imp-t1, iff-t2.
- **Post-test:** iff-t2, or-t1, neg-t1, imp-t1, and-t1.

Each form has 4 items per connective: 3 at Level 2 and 1 at Level 3. Answers are never stored in the set definitions; the truth evaluator computes them.

## Rules

These rules are checked by `backend/tests/unit/test-items-v4.test.js` and `backend/tests/integration/test-sets-v4.test.js`. `publish-test-sets-v4.js` refuses to publish if any of them fails.

- **True/false balance:** 10 of the 20 answers on each form are true. On a test with all answers "true", the scoring path gives 10 of 20.
- **Distinct tasks:** each form has 20 distinct tasks under the reservation identity.
- **No pre/post overlap:** no formula-and-assignment pair appears on both forms.
- **The five Level 3 items** are not identical or logically equivalent to any other test item.
  - The Level 2 positions 1–15 contain ten pairs of logically equivalent formulas per form (for example ¬(p→q) and p∧¬q). Each pair uses different values, so the tasks differ.
  - All of these pairs were already on the v1 and v3 forms; v4 adds none.
- **C1:**
  - Every practice template related to any v4 item is already excluded by C1: 40 template relations, none of them new.
  - The C1 protected set (`sourceTestItems`, 60 tasks) already covers all 20 items of both forms. v4 adds no new task and excludes no further practice item.
- **Locks:** with v4 published, the post-test and practice both answer 409 `PRETEST_REQUIRED` until the v4 pre-test is submitted, and both open afterwards.

## Review status

- **Level 3 items:** these five items, with these exact pre-test and post-test values, were part of the v2 forms. The thesis adviser approved those forms on 2026-11-24, as reported by the author (`docs/test-sets-v2.md`, "Review"). v4 reuses the items unchanged; only their positions differ.
- **Level 2 items:** recorded as in v3. Positions 1–10 are the v1 items; positions 11–15 are the five v3 items, which the author published on 2026-11-25 with no adviser approval recorded.
- **The 20-item forms as a whole** are the author's decision of 2026-11-25. No adviser approval of the v4 forms is recorded, and no item is marked expert-reviewed.

## Publication

```
node --env-file=.env scripts/publish-test-sets-v4.js                          # dry run (READ ONLY)
node --env-file=.env scripts/publish-test-sets-v4.js --write --allow-v3-sessions
```

`--write` does the following:
- reuses the v2 exercise rows and reservations, creating any that are missing;
- creates `pretest-v4` / `posttest-v4`;
- retires v3, the same way v3 retired v2.

Sessions already on v3 keep resuming with their results. `--allow-v3-sessions` confirms that existing v3 sessions are not participant data. The script writes the published forms to `docs/published-test-sets-v4.json`.

Published on local `thesis_dev` (localhost) on 2026-11-25, after a dry run with the same result:
- `pretest-v4` / `posttest-v4` were created with 20 items each, and `pretest-v3` / `posttest-v3` were retired.
- No new exercise rows or reservations were needed: the v2 Level 3 rows were reused, and reservations stay at 60.
- Each form has 10 true answers.
- 204 active practice items were checked, 0 newly excluded, and the C1 practice audit is clean.
- The 12 sessions already on v3 keep resuming: 9 browser-spec `e2e-test-` accounts, 1 other local account, and 1 pre-created participant account with a pre-test and a post-test from local testing. None has a research-consent record; local consent is disabled.
- The forms are recorded in `docs/published-test-sets-v4.json`.

Nothing was written to Render. Production gets the sets through the content copy.

## Analysis and screening

- **Export:** `test-items.csv` gains a `level` column (2 or 3).
- **`analyze-study.js`** reads the item count, items per connective and items per level from the data. It reports:
  - KR-20 over the 20 items;
  - per-connective results (4 items each, descriptive);
  - **per level, descriptive, beside the totals:** Level 2 out of 15 and Level 3 out of 5, as correct answers M (SD) and percentage, with no significance tests per level.
- **Effort screening** needs no change. The threshold is 3 s plus 1 s per intermediate step, from the export's `steps` column, so it covers every position. The Level 3 items get 5 s for ¬((p∧q)∨r), which has 2 steps, and 4 s for the other four, which have 1 step each.
