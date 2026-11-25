# Formal tests v5: 15 items per form

On 2026-11-25 the author changed the earlier decision: the tests use 15 items per form, not 20. Each form is the ten v1 items at positions 1–10, unchanged, followed by five Level 3 items reused from `backend/src/config/test-items-v2.js` at positions 11–15. Each Level 3 item keeps its existing v2 pre-test and post-test values. The five v3-only Level 2 items (neg-l2, and-l2, or-l2, imp-l2, iff-l2) are dropped.

v5 supersedes v4 (`docs/test-sets-v4.md`) and v3. v4 stays exactly as published, retired; no published set was edited.

## Forms

- **Positions 1–10:** the v1 items, unchanged, with the same exercise IDs (`docs/published-test-sets.json`).
- **Positions 11–15:** the five Level 3 items, version `test-item-l3-v1`, using the same exercise rows as in v2. They are listed in `backend/src/config/test-items-v5.js`:

| ID | Formula | Root case | Pre-test values | Post-test values |
|---|---|---|---|---|
| neg-t1 | ¬((p∧q)∨r) | operand true | p=T, q=T, r=T | p=T, q=T, r=F |
| and-t1 | (p↔q)∧r | all parts true | p=F, q=F, r=T | p=T, q=T, r=T |
| or-t1 | (p↔q)∨r | some part true | p=F, q=T, r=T | p=F, q=F, r=T |
| imp-t1 | (p→q)→r | counterexample | p=T, q=T, r=F | p=F, q=T, r=F |
| iff-t1 | (p→q)↔r | match | p=T, q=T, r=T | p=T, q=F, r=F |

Order of positions 11–15:
- **Pre-test:** neg-t1, and-t1, or-t1, imp-t1, iff-t1.
- **Post-test:** iff-t1, or-t1, neg-t1, imp-t1, and-t1.

Each form has 3 items per connective: 2 at Level 2 and 1 at Level 3. Answers are never stored in the set definitions; the truth evaluator computes them.

## Rules

These rules are checked by `backend/tests/unit/test-items-v5.test.js` and `backend/tests/integration/test-sets-v5.test.js`. `publish-test-sets-v5.js` refuses to publish if any of them fails.

- **True/false balance:** 8 of the 15 answers on each form are true and 7 false. On a test with all answers "true", the scoring path gives 8 of 15.
- **Distinct tasks:** each form has 15 distinct tasks under the reservation identity.
- **No pre/post overlap:** no formula-and-assignment pair appears on both forms.
- **The five Level 3 items** are not identical or logically equivalent to any other test item.
  - The v1 items at positions 1–10 contain three pairs of logically equivalent formulas per form. Each pair uses different values, so the tasks differ.
  - These pairs were already on the v1 forms; v5 adds none.
- **C1:**
  - Every practice template related to any v5 item is already excluded by C1: 26 template relations, none of them new.
  - The C1 protected set (`sourceTestItems`, 60 tasks) already covers all 15 items of both forms. No practice item is newly excluded.
- **Locks:** with v5 published, the post-test and practice both answer 409 `PRETEST_REQUIRED` until the v5 pre-test is submitted, and both open afterwards.

## Review status

- **Every item:** all 15 items of each form, with these exact values, were on the v2 forms that the thesis adviser approved on 2026-11-24, as reported by the author (`docs/test-sets-v2.md`, "Review"). That covers the ten v1 items at positions 1–10 and these five Level 3 items. v5 reuses them unchanged; only the selection and the positions of the Level 3 items differ.
- **The 15-item selection** is the author's decision of 2026-11-25. No adviser approval of the v5 forms is recorded, and no item is marked expert-reviewed.

## Publication

```
node --env-file=.env scripts/publish-test-sets-v5.js                          # dry run (READ ONLY)
node --env-file=.env scripts/publish-test-sets-v5.js --write --allow-v4-sessions
```

`--write` does the following:
- reuses the v2 exercise rows and reservations, creating any that are missing;
- creates `pretest-v5` / `posttest-v5`;
- retires v4, and v3 if it is still active.

v4 is never edited, and sessions already on v4 or v3 keep resuming with their results. `--allow-v4-sessions` confirms that existing sessions on the sets being retired are not participant data. The script writes the published forms to `docs/published-test-sets-v5.json`.

Published on local `thesis_dev` (localhost) on 2026-11-25, after a dry run with the same result:
- `pretest-v5` / `posttest-v5` were created with 15 items each, and `pretest-v4` / `posttest-v4` were retired, unchanged. v3, v2 and v1 were already retired.
- No new exercise rows or reservations were needed; reservations stay at 60.
- Each form has 8 true answers.
- 204 active practice items were checked, 0 newly excluded, and the C1 practice audit is clean.
- The only v4 sessions are 2 browser-spec `e2e-test-` accounts, with no consent record; they keep resuming.
- The real-API browser specs pass against v5.
- The forms are recorded in `docs/published-test-sets-v5.json`.

Nothing was written to Render. Production gets the sets through the content copy.

## Analysis and screening

- **Export:** `test-items.csv` has the `level` column, added with v4.
- **`analyze-study.js`** reads the item count, items per connective and items per level from the data. It reports:
  - KR-20 over the 15 items;
  - per-connective results (3 items each, descriptive);
  - **per level, descriptive, beside the totals:** Level 2 out of 10 and Level 3 out of 5.
- **Effort screening** needs no change. The threshold is 3 s plus 1 s per intermediate step, from the `steps` column, so it covers every position. The Level 3 items get 5 s for ¬((p∧q)∨r), which has 2 steps, and 4 s for the other four, which have 1 step each.
