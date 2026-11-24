# Formal tests v3: 15 items per form

Author decision, 2026-11-25: shorten the pre-test and post-test from 25 to 15 items, Level 2 only, three per root connective, because the thesis adviser said the 25-item tests were too long. The planned English test section is cancelled. v3 supersedes v2 (`docs/test-sets-v2.md`).

## Forms

Each form is the ten v1 items (positions 1-10, in their v1 order, same exercise IDs; `docs/published-test-sets.json`) followed by five new Level 2 items, version `test-item-l2-v1`, defined in `backend/src/config/test-items-v3.js`:

| ID | Formula | Root case | Pre-test values | Post-test values |
|---|---|---|---|---|
| neg-l2 | ¬(p↔q) | operand true | p=T, q=T | p=F, q=F |
| and-l2 | ¬(p∧q)∧p | some part false | p=T, q=T | p=F, q=T |
| or-l2 | ¬p∨¬q | some part true | p=F, q=F | p=T, q=F |
| imp-l2 | ¬q→¬p | true case | p=F, q=T | p=T, q=T |
| iff-l2 | ¬p↔¬q | match | p=T, q=T | p=F, q=F |

Positions 11-15: pre-test neg-l2, and-l2, or-l2, imp-l2, iff-l2; post-test iff-l2, or-l2, neg-l2, imp-l2, and-l2.

Checked by `backend/tests/unit/test-items-v3.test.js`: every item is Level 2; three items per root connective per form; 15 distinct tasks per form; no task on both forms under the reservation identity (four of the formulas are symmetric in p and q, which is why the two copies never use mirrored values); each pre/post pair has the same root case; each new formula is equivalent only to existing test items or to templates already excluded by C1, so no active practice item becomes newly excluded; 8 of the 15 answers on each form are true.

## Adviser review

**Not yet done.** No approval is recorded here. The author will supply the reviewer's name and the date once the thesis adviser has reviewed the five new items.

## Publication

```
node --env-file=.env scripts/publish-test-sets-v3.js                          # dry run (READ ONLY)
node --env-file=.env scripts/publish-test-sets-v3.js --write --allow-v2-sessions   # only after the adviser review
```

`--write` inserts the ten new exercise rows, reserves the ten new tasks, creates `pretest-v3` / `posttest-v3` and retires v2. Sessions already on v2 keep resuming with their results, and the v2 Level 3 reservations stay. `--allow-v2-sessions` confirms that existing v2 sessions are not participant data. The dry run also reports any active practice item the new items would newly exclude under C1.

Dry run on local `thesis_dev`, 2026-11-25: 10 new exercise rows, 10 reservations, retires `pretest-v2` and `posttest-v2`; v2 has 7 sessions (6 pre-test, 1 post-test; development accounts); 234 active practice items checked, 0 newly excluded. Nothing was written.

## Related changes

- C1 protected set: 60 items (v1 + v2 + the ten new v3 tasks) for the AI batch, AI exercise storage and the audits (`backend/src/persistence/protected-test-items.js`).
- Consent: `consent-v2` changes only the procedures text (15-question tests, a short guide first).
- Students see the question count from the published set (Tests page, "Where to focus" shows "x of 3").
- Chapter 4 analysis reads the item count and items per connective from the data; per-connective results are descriptive only.
