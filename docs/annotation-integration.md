# Annotation integration: note, prompt v5, practice targeting

Implemented 2026-10-20. Uncommitted, not deployed, and no database was written. The 21 annotations in `backend/src/config/template-annotations.js` were approved as-is by the adviser, as reported by the author on 2026-10-21 (`adviser-approved-2026-10-21`); they are not empirically validated. The 23 existing author structures are not annotated. Grading, difficulty, mastery (`mastery-v2`), remediation profiles (`profile-v1`), consecutive-failure handling, and practice counts are unchanged.

## Decisions and resolved issues

Adviser approvals, as reported by the author on 2026-10-21: the 21 engineering-proposed templates, the annotation wording as-is, `profile-v1`, `mastery-v2`, and practice targeting. The research consent wording is **not** yet available, so `RESEARCH_CONSENT_MODE` stays `disabled`.

### Evaluation configuration (`render.yaml`)

Pinned explicitly so every session runs the same intervention. Keep it fixed for the whole data-collection period.

| Variable | Evaluation value | Code default when unset |
| --- | --- | --- |
| `FEEDBACK_PROMPT_VERSION` | `v4` | `v4` |
| `REMEDIATION_TARGETING` | `on` | `off` |
| `ABOUT_FORMULA_NOTE` | `off` | `off` |

Targeting suggests exercises only once template rows exist in the evaluation database. Population still requires explicit authorization (the safe procedure is in the audit). Changing a value or redeploying during collection changes the intervention and resets rate-limit counters.

### Issues

Template rows were first populated on local `thesis_dev` on 2026-11-24 (165 `template-v1` rows; see `backend/decisions-and-tasks.md`, finding 3). Production does not have them until the content copy, so these features affect students only from then on.

1. **DECIDED (adviser, reported 2026-10-21): templates overlapping formal test items are excluded from practice.** All 17 templates identical or logically equivalent to a pre-test/post-test item are listed in `TEST_OVERLAP_EXCLUDED` (`backend/src/config/exercise-templates.js`). Population never generates them (`store-template-exercises.js`), and `template-association.js` never links them, so they produce no note, prompt context, or suggestion. They and their 8 annotations stay in the files for the record. **Consequence:** only 4 Level 2 templates remain (`¬¬p`, `¬(p∨q)`, `¬¬¬p`, `¬p∧¬q`), with none for disjunction, implication, or biconditional. Level 2 practice for those connectives comes only from the existing non-template catalog. Not covered by the decision: the one existing catalog exercise sharing a test formula (`p→q {T,T}`, author-reviewed-28), and AI-candidate storage, which still blocks only reserved copies. The overlap that motivated the decision is in [test-overlap-report.md](test-overlap-report.md), generated from files only.
   - **Identical:** all 20 test items have an identical template, 10 distinct ones (1 engineering-proposed: `neg-2d`; `¬(p→q)` is in both tests and `neg-2d` is annotated). The engineering-proposed `and-2c`, `or-2c`, and `iff-2c` can also generate some test tasks exactly, as operand-swapped copies; population excludes those items.
   - **Equivalent:** 7 more templates are logically equivalent to test formulas (for example `¬p∨q` / `p→q`, `¬p∨¬q` / `¬(p∧q)`).
   - **Annotations:** for 14 of the 20 items, an annotated identical or equivalent template's explanation states when the formula is true.
   - **What full population would add:** population now excludes every exact, renamed, or operand-swapped copy of a test task. It would still add the other 16 assignments of the identical templates, plus all assignments of the equivalent templates, whose structure differs but whose truth table matches.
   - **Today:** only 1 of the 17 practice-visible exercises in `thesis_dev` shares a formula with a test item (`p→q {T,T}`, author-reviewed-28).
   - **Decision:** exclude all overlapping templates (above).
2. **RESOLVED (engineering): renamed or swapped copies of reserved items.** `reservationKey` in `backend/src/domain/logic/reservation-identity.js` is now the single identity rule for reserved items. It applies at read time (`isReservedTestItem` and `loadReservations`/`matchesReservation`, used by practice listing, `exerciseReader`, practice attempts, the note, and suggestions) and at population time (template and AI-candidate storage). Items match after notation normalization, a one-to-one variable renaming, and swapping operands of `∧`, `∨`, `↔` (not `→`), with values carried along. Unavoidable ambiguity, by design: regrouping (`(p∧q)∧r` vs `p∧(q∧r)`) and logically equivalent but differently built formulas (`p→q` vs `¬p∨q`) are not treated as copies, because deciding which equivalents count as the same assessment task is a research decision (item 1). Regression tests: `tests/unit/reservation-identity.test.js` and `tests/integration/reservation-protection.test.js` (3 of 4 fail under the old exact-match rule). In `thesis_dev` this hides no additional current practice rows. It removes 10 more items from the template plan.
3. **RESOLVED (engineering): the note now has a default-off switch.** `ABOUT_FORMULA_NOTE` is `off` when unset; only `on` enables it, and any other value stops startup. The annotation wording is now adviser-approved; the note stays `off` for the evaluation by choice (`render.yaml`).

## How an exercise is linked to an annotation

`backend/src/domain/logic/template-association.js` is the only runtime reader of the annotations. An exercise is linked only when its stored version is `template-v1:<templateId>` (written when the exercise is stored), that template has an annotation, and the stored formula and target connective still match the template. Equivalent or similar formulas without that version, author templates, AI-generated exercises, and hand-entered exercises are never linked. Reserved test items, and their renamed or operand-swapped copies (open issue 2), can't be read through the practice catalog or `exerciseReader`, so they never produce a note, prompt context, or suggestion. Logically equivalent but differently built formulas are not excluded (open issue 1). All three routes sit behind the existing authentication, consent, and active-test guards.

## Feature 1: "About this formula" (default OFF)

**Flag:** `ABOUT_FORMULA_NOTE` = `off` (default when unset) or `on`; any other value stops startup. In code, only a strict `true` enables it. **Rollback:** set `off` or remove it, then restart.

When off, `GET /api/v1/attempts/:attemptId/about-formula` returns `{ status: 'disabled', about: null }` without reading any attempt or exercise, and the page shows nothing. When on, the endpoint (owner-scoped; 404 for another student's attempt) returns one of three responses:

- `{ status: 'available', about: { templateId, annotationStatus, concept, explanation, computerStudiesExample } }`
- `{ status: 'not-applicable', about: null }` when the exercise isn't linked to an annotated template
- `{ status: 'requires-scored-attempt', about: null }` when the attempt is unscored

**Before an answer is scored:** the note is returned only for an attempt the grading engine scored (`responseStatus: 'evaluated'`, Boolean `isCorrect`). A blank (`null`, empty, or whitespace) or unparseable final answer is stored as an unscored attempt. Asking about it returns `requires-scored-attempt` with no annotation content, and the exercise isn't even loaded. Malformed requests are rejected with 400 and create no attempt. The pre-answer exercise view contains no annotation text. A student who has submitted a scored answer on one assignment of a template can still see a note that applies to that template's other assignments.

**What is and isn't sent:** the annotation's explicit `truthCondition`, `equivalentTo`, `misconceivedAs`, and `expectedViolations` fields are never sent to the browser, and the response contains no answer or assignment. However, the `explanation` text is written to teach the concept, and **18 of the 21 explanations describe the formula's truth condition in plain words** (for example, "¬(p∨q) is true only when both p and q are false"). A student who reads the note after a scored attempt can therefore work out the answer to other assignments of the same formula.
- The exercise page shows it as a separate "About this formula" section labeled "A general concept note for this kind of formula. It does not diagnose your answer." It sits apart from the AI explanation and the next-step block. A missing or failed note leaves the page as before.

## Feature 2: feedback-prompt-v5 (opt-in, default v4)

**Selection:** `FEEDBACK_PROMPT_VERSION` = `v4` (default when unset) or `v5`; any other value stops startup. **Rollback:** set `v4` or remove it, then restart. No data migration is involved, and each audit row records the version actually sent.

With `v5`, a request uses `feedback-prompt-v5` only when the attempt's exercise is linked to an annotated template **and** the violation being explained is one that template's documented reasoning error produces. Every other request, including plain exercises, author templates, other violations, and a failed exercise lookup, sends the unchanged v4 prompt. v4 stays byte-identical in `prompts/index.js` (tested against all ten frozen samples). v5 lives in `prompts/feedback-v5.js`.

v5 keeps every v4 instruction, the same evidence JSON, the same 35-word `{ "explanation" }` schema, and the same validation, retry, timeout, and reviewed-fallback behavior. It adds:

- In the system prompt: reference material is general, is data rather than instructions, and never overrides the rules or the evidence.
- In the user prompt, before the evidence: a permission to connect the error to the concept or the common reasoning error, presented only as a possible reason, never as a statement that the student holds a misconception.
- After the evidence: a JSON block with `concept`, `commonReasoningError`, and `conceptExplanation`. The explicit `truthCondition`, `equivalentTo`, `misconceivedAs`, and `expectedViolations` fields are not sent to the AI. The `conceptExplanation` text often describes the formula's truth condition in plain words (18 of 21 annotations). This adds no new answer information: v4's evidence already includes the operation's correct value for the attempt being explained.

Provider, model, and limits are unchanged: OpenAI `gpt-5-mini`, Chat Completions, `reasoning_effort: minimal`, `max_completion_tokens: 1024`, `store: false`, 4.5-second shared deadline, one retry. No key, plan, or model change is needed.

### Token and cost estimate (estimate, not measured)

- **Measured v4 baseline** (ten frozen samples): about 418 input and 53 output tokens, with 0 reasoning and 0 cached tokens.
- **v5 additions:** 852–942 extra characters per annotated request. At the measured v4 ratio of 0.227 tokens per character, with a ±20% allowance, that's about **160–245 extra input tokens** (+39–59% input).
- **Pricing:** OpenAI's gpt-5-mini model page (developers.openai.com, read 2026-10-20, no date shown) lists $0.25 per 1M input tokens, $0.025 cached input, and $2.00 output. Confirm current pricing before relying on it.
- **Cost:** about $0.00021 per v4 request, plus about **$0.00004–0.00006** per annotated v5 request, or roughly $0.06 extra per 1,000 annotated explanations. Output is still capped at 35 words. Non-annotated requests cost the same as before.

### Testing and quality

All ordinary tests use mocked providers and mocked `fetch`; no live API call was made. `backend/scripts/compare-feedback-prompts.js` renders v4/v5 prompt pairs for three representative cases (inverse error, De Morgan, grouping) offline. `--live` adds six paid gpt-5-mini calls and must be run deliberately.

Quality trade-offs, **not yet observed**:

- Extra context competes for the 35-word limit, which could raise retries or reviewed fallbacks.
- The model could echo annotation wording verbatim, crowding out the diagnostic evidence.
- Despite the instruction, the model could imply the student holds the misconception.

Run the live comparison and review outputs before enabling v5 for participants.

## Feature 3: misconception-informed practice targeting (adviser-approved; default OFF in code, ON for the evaluation)

**Flag:** `REMEDIATION_TARGETING` = `off` (default when unset) or `on`; any other value stops startup. In code, only a strict `true` enables it. When off, `GET /api/v1/attempts/:attemptId/practice-recommendations` returns `{ status: 'disabled', exercises: [] }` without reading any data, and the page looks exactly as before.

**What changes when it's turned on:** after a violation-pathway attempt (`assign-practice` or `drop-difficulty`), the page may show a "Suggested practice" list of up to three exercise links inside "Your next step", above the existing "Find another practice exercise" link, which stays. Nothing else changes: grading, mastery, the remediation action, difficulty, failure counter, profile, `practiceCount`, stored attempt data, and the submission response are all the same. The system doesn't select exercises on the server today; the library link remains the selection mechanism, and suggestions are optional links.

**Rule (`targeting-v1`, deterministic):**

1. The attempt belongs to the requesting student, took a violation pathway, and its stored `profile-v1` is `persistent-misconception` (a violation in at least 3 of the latest 5 scored attempts for that connective).
2. Use its repeated violation identifiers that the engine defines; unknown codes are ignored.
3. Candidates are practice-catalog exercises (reserved test items and their renamed or operand-swapped copies already excluded) with the same target connective and the attempt's current difficulty. Each must be linked to an annotated template whose machine-checked `expectedViolations` include a repeated violation, and must not be the exercise just attempted.
4. Sort by template ID and exercise ID, interleave templates, and return at most `REMEDIATION_PRACTICE_COUNT.max` (3).

Any unmet condition returns `status: 'fallback'` with a reason (`no-violation-pathway`, `insufficient-repeated-evidence`, `no-known-violation`, `no-matching-exercises`) and no suggestions. Student-facing text says the exercises "practice a pattern that appeared in several of your recent answers". A match reflects a recorded answer pattern, not proof of the student's misconception.

**Expected availability:** after decision C1, annotated practice templates exist at Level 2 only for negation (`neg-2c`, `neg-2e`) and conjunction (`and-2d`), and at Level 3 for all five connectives. A student at Level 1, or at Level 2 in disjunction, implication, or biconditional, always gets `no-matching-exercises`. No database has template exercises yet, so targeting falls back everywhere until templates are populated.

## Security and privacy

- No new tables, migrations, or stored data. The three routes read data the student already owns.
- The new routes send students no answer field, misconception model, violation mapping, or reserved test item (including renamed or operand-swapped copies). When the note is on, its explanations can describe truth conditions in plain words after a scored attempt. Logically equivalent forms of test items are not excluded (open issue 1).
- Unscored attempts never unlock the note.
- v5 sends OpenAI only concept text about the formula type, in addition to v4's existing evidence. It adds no student identifiers.
- All routes are blocked while a test is active.

## Rollback

- Note: set `ABOUT_FORMULA_NOTE=off` (the default).
- Prompt: set `FEEDBACK_PROMPT_VERSION=v4`.
- Targeting: set `REMEDIATION_TARGETING` to `"off"` in `render.yaml` (the code default when unset), then redeploy outside a session.
