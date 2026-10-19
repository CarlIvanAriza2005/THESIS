# Live test-set inventory

Source: live catalog after migration 005 verification. No sets have been created. E-labels refer only to this inventory; UUIDs are the actual exercise identifiers.

31 records: 28 author-reviewed and 3 AI-rule-validated negation records. All stored answers and difficulty levels agree with the current domain evaluator/classifier. AI validation is not human review.

## Availability

| Target connective | Level | Records | Distinct parsed formulas |
|---|---:|---:|---:|
| biconditional | 2 | 3 | 2 |
| biconditional | 3 | 2 | 2 |
| conjunction | 2 | 3 | 2 |
| conjunction | 3 | 2 | 1 |
| disjunction | 2 | 3 | 2 |
| disjunction | 3 | 2 | 1 |
| implication | 2 | 4 | 2 |
| implication | 3 | 2 | 2 |
| negation | 1 | 5 | 2 |
| negation | 2 | 3 | 3 |
| negation | 3 | 2 | 2 |

## Full selection inventory (author-facing answer key)

| Label | Exercise ID | Target | Level | Formula | Assignment | Answer | Source |
|---|---|---|---:|---|---|---|---|
| E01 | 2592e888-c68c-4329-a8b2-b0f95de498d3 | biconditional | 2 | pâ†”q | p=true, q=false | false | Author reviewed |
| E02 | bc9a5449-fc78-4d9a-ab8f-ace1bbd7842c | biconditional | 2 | pâ†”q | p=true, q=true | true | Author reviewed |
| E03 | 5ca8b89a-2aa7-437e-a13d-ebfee667f56f | biconditional | 2 | Â¬pâ†”q | p=true, q=false | true | Author reviewed |
| E04 | 2479df75-4239-487c-a3db-e6b9e475ae73 | biconditional | 3 | (pâˆ¨q)â†”r | p=false, q=false, r=false | true | Author reviewed |
| E05 | aa317e4e-d054-466c-a511-ffabde7b7944 | biconditional | 3 | pâ†”(qâˆ§r) | p=true, q=true, r=true | true | Author reviewed |
| E06 | 6fff5876-2c6b-41d5-a16e-4526f53449f4 | conjunction | 2 | pâˆ§q | p=true, q=false | false | Author reviewed |
| E07 | b95e3cce-b776-4075-a396-9d9df8269c48 | conjunction | 2 | pâˆ§q | p=true, q=true | true | Author reviewed |
| E08 | b91e0b0d-8650-4c56-ae0d-975c87ff6d12 | conjunction | 2 | pâˆ§Â¬q | p=true, q=true | false | Author reviewed |
| E09 | 2c2cbd87-5dd0-43d7-a214-72c087e8e27e | conjunction | 3 | pâˆ§qâˆ§r | p=true, q=true, r=false | false | Author reviewed |
| E10 | 48da90ba-d1b7-440a-ad7b-91d9007b736a | conjunction | 3 | pâˆ§qâˆ§r | p=true, q=true, r=true | true | Author reviewed |
| E11 | 4c1526a4-acfb-4f83-ab1b-7a8e49484caf | disjunction | 2 | pâˆ¨q | p=false, q=false | false | Author reviewed |
| E12 | 5bddf07b-06ef-4d69-a71b-3ab6eed7a73c | disjunction | 2 | pâˆ¨q | p=true, q=false | true | Author reviewed |
| E13 | 1256a465-ff43-4275-a0ab-978976595916 | disjunction | 2 | pâˆ¨Â¬q | p=false, q=false | true | Author reviewed |
| E14 | 055de613-1bc1-4d5f-a2d6-1347f281a4c9 | disjunction | 3 | pâˆ¨qâˆ¨r | p=false, q=false, r=false | false | Author reviewed |
| E15 | 19d166a5-1bdf-48c2-a900-76b3d4acd49c | disjunction | 3 | pâˆ¨qâˆ¨r | p=false, q=false, r=true | true | Author reviewed |
| E16 | 350e9672-a51b-4471-a9e4-c4da4175aeed | implication | 2 | pâ†’q | p=true, q=false | false | Author reviewed |
| E17 | be0a8bb2-1cfe-4b68-a3cc-5df122b3c05d | implication | 2 | pâ†’q | p=false, q=true | true | Author reviewed |
| E18 | d3dcfe3c-dfc9-4817-ad46-6b355da8a78c | implication | 2 | pâ†’q | p=true, q=true | true | Author reviewed |
| E19 | 860ed331-5693-49a5-af77-f0a804e59fc0 | implication | 2 | Â¬pâ†’q | p=true, q=false | true | Author reviewed |
| E20 | 0c0ee5ab-324a-4f9e-a7c0-010b5723490f | implication | 3 | (pâˆ§q)â†’r | p=true, q=true, r=true | true | Author reviewed |
| E21 | e6450b81-06fb-44f3-a610-57821d45f016 | implication | 3 | pâ†’(qâˆ§r) | p=true, q=true, r=false | false | Author reviewed |
| E22 | 62f3c8b5-14ab-47d9-9622-5bd6d227148b | negation | 1 | Â¬(p) | p=false | true | AI validated |
| E23 | 11530d25-117e-4aef-a8fe-47d0e20557e1 | negation | 1 | Â¬p | p=false | true | AI validated |
| E24 | 5a37d3a4-b5fd-4e1a-ac0a-7e7271f2c336 | negation | 1 | Â¬p | p=false | true | Author reviewed |
| E25 | ca99b7ca-84de-4ef0-a555-c3410ac64d66 | negation | 1 | Â¬p | p=true | false | Author reviewed |
| E26 | 4522820a-6fbb-42bd-ab0a-f64515fbc87d | negation | 1 | Â¬q | q=true | false | Author reviewed |
| E27 | 4f779c58-e92b-40e9-9ff4-28d7a7429153 | negation | 2 | Â¬(p -> q) | p=true, q=false | true | AI validated |
| E28 | bec2534d-ea5e-44f4-a34c-f09495423138 | negation | 2 | Â¬(pâˆ§q) | p=true, q=false | true | Author reviewed |
| E29 | 90348999-1855-47f0-a31e-4f5ee082e9f2 | negation | 2 | Â¬Â¬p | p=true | true | Author reviewed |
| E30 | 1725f305-7b70-43da-abb6-4a0fab32d0cb | negation | 3 | Â¬(pâˆ§qâˆ§r) | p=true, q=true, r=false | true | Author reviewed |
| E31 | 6182df71-0509-4beb-a620-f844f62b48c5 | negation | 3 | Â¬Â¬Â¬Â¬p | p=true | true | Author reviewed |

## Balance decisions before assembly

- Different IDs do not guarantee different formulas. Treat parentheses/notation variants as duplicates: E22?E25 all parse as ?p. Variable renaming (?p versus ?q) changes the visible formula but is only a surface variant.
- Conjunction Level 3 (E09/E10) and disjunction Level 3 (E14/E15) each have only one formula. Neither can be split across two nonrepeating forms at that level.
- Equal root-connective and difficulty counts do not guarantee equal internal structure: e.g. p?q versus p??q adds a negation/intermediate answer. E30 versus E31 is especially unequal internally despite sharing Level 3.
- A five-item-per-form Level-2 blueprint (one of each target connective) is possible with different formulas. It is a planning option, not an approved instrument. Each binary target has only two distinct Level-2 formulas, so one form must use the simple formula and the other its negated variant; consider alternating which form receives the extra step.
- A ten-item-per-form Level-2/Level-3 blueprint (one per target at each level) needs new conjunction and disjunction Level-3 formulas at minimum. Further matching of formula length, variables, internal connectives and truth-case coverage may require additional items.
- Existing practice catalog items remain visible in practice; disjoint pre/post forms alone do not prevent practice exposure to those items. Reserve/exclude selected items from practice if required by the study protocol.

No ordered lists are committed yet. Confirm the per-form blueprint and acceptable matching criteria first, then review proposed side-by-side positions and UUID lists.
