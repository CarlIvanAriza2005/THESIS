# System vs. manuscript: discrepancy scan

Nov 22, 2026 · @jpxfrd

The redlined manuscript matches the code far better than it did before, but the scan found three items that block participant evaluation, seven places where a documented claim does not match running behaviour, and a remediation catalog too thin to deliver the targeted practice the paper promises.

## Fix before data collection

Three items block participant evaluation. The first is urgent.

**1. A live OpenAI API key is in the archive you sent.** `backend/.env` is included in the zip and holds real values for `DATABASE_URL`, `JWT_SECRET` and `OPENAI_API_KEY`. `.gitignore` excludes it from git, but the zip bypassed that. Revoke that OpenAI key and issue a new one, rotate `JWT_SECRET` (rotating it signs out every account, so do it before participants register), and change the database password. Anyone who received this archive can spend against your OpenAI account.

**2. The consent gate is disabled in the deployed configuration.** `render.yaml` sets `RESEARCH_CONSENT_MODE=disabled`. Your own `docs/research-consent.md` says in bold: do not begin participant evaluation with consent mode disabled. The implementation is finished and migration 009 exists, but no participant information document has been written or published, so no account can accept anything. Before the evaluation period you need to author the research and privacy information, set `published: true`, point `RESEARCH_CONSENT_FILE` at it, and set the mode to `required`. This is also what makes the new 3.8.4 Ethical Considerations section true rather than aspirational.

**3. Three of the ten pre-test items are not reviewed instructional content.** Items 4 (`p -> q`) and 7 (`p ∧ ¬q`) carry version `manual-test-v1` and their IDs are the two entries in `backend/src/config/manual-exercise-fixtures.js`, a file whose first line reads "Manual pipeline fixtures, not expert-reviewed instructional content." Item 1 (`¬(p -> q)`) carries `ai-rule-validated-v2`; `docs/test-set-inventory.md` states that AI validation is not human review. The manuscript calls the instrument "researcher-validated" and commits to a Content Validity Index. Either replace those three with author-reviewed items and republish the set, or have all ten reviewed before the pre-test is administered. The post-test is clean: five `author-reviewed-28-v1` and five `approved-test-variant-v1`.

## Where the manuscript and the code disagree

Eight claims do not match running behaviour. None is fatal; all are answerable in a defense only if you change the text first.

| # | Manuscript says | The system does | Evidence |
| --- | --- | --- | --- |
| 1 | The EXERCISE entity has an `is_ai_generated` boolean distinguishing static from AI-generated variants (3.5.2 ERD) | No such column exists. Provenance is carried in the `version` text field (`ai-rule-validated-v2` vs `author-reviewed-28-v1`) and by `ai_generation_logs.exercise_id` | `001_initial_assessment_contracts.sql` |
| 2 | An AI\_FEEDBACK entity stores the explanation, the rule violation identifier, **the prompt used**, and the timestamp (3.5.2 ERD) | The table is `feedback_request_logs` and stores `prompt_version`, not the prompt text. It also stores provider, model and outcome, which the ERD does not mention | `004_feedback_request_audit.sql` |
| 3 | Exercise prompts specify an output format of question text, correct answer, connective type tag (3.7.3) | The required JSON is `formula`, `variableAssignment`, `proposedCorrectValue`. There is no question text and no connective tag; the connective is a request parameter, re-checked against the parsed root | `integrations/ai/prompts/index.js` |
| 4 | When the API is unavailable the system displays a **reviewed** pre-written explanation (1.5, 3.6.1, 3.7.2) | The ten fallback explanations are author-reviewed only. The file states `expertReviewed: false` and "No separate IT expert review is claimed" | `config/reviewed-feedback.js` |
| 5 | Nesting depth, variable count and truth-table complexity are dynamically adjusted to each student's cognitive capacity (2.1.2) | Difficulty only ever falls. After three consecutive failures it drops one level with a Level 1 floor; no code path raises it. A correct retry returns `advance`, which the comments explicitly say is not a difficulty promotion | `rule-engine/remediation-rules.js` |
| 6 | The Adaptability Score (Sa) quantifies variance in performance across logic modules (3.6.4, 3.8.3) | Not implemented anywhere. What the system exports instead is per-misconception episode metrics: resolution rate, median attempts to resolve, violation rate before and after | `analysis/remediation-metrics.js` |
| 7 | Feedback is a "concise, student-friendly explanation" (3.7.3) | A hard 35-word cap, stated in the prompt and enforced by response validation; over-long replies are retried once, then fall back | `integrations/ai/prompts/index.js`, `providers/openai-provider.js` |
| 8 | 30 AI-generated feedback explanations **and 30 AI-generated exercises across all five connective types** are expert-rated before deployment (3.7.3) | Only three AI-generated exercises exist, all negation (two Level 1, one Level 2). There is no pool of 30 AI exercises to sample, and none for the other four connectives | `docs/test-set-inventory.md` |

Two smaller things. The paper names Bcrypt; the dependency is `bcryptjs`, the pure-JavaScript implementation. And `render.yaml` sets `REMEDIATION_TARGETING=on` while `.env.example` still says "PENDING ADVISER APPROVAL: keep off" — `docs/remediation-supply-report.md` records the approval on 2026-10-21, so update the example file rather than the deployment.

On item 5, the honest correction is small: say that difficulty is reduced on repeated failure and never raised automatically, and that students choose their own exercises from the library. On item 6, either implement Sa or replace it in 3.6.4 and 3.8.3 with the episode metrics the system already produces — those are a stronger result than Sa anyway, because they measure whether a specific misconception stopped recurring.

## Exercise supply cannot deliver the remediation the paper describes

This is the largest gap, and it is operational rather than textual. The paper says that after a violation the engine assigns two to three practice exercises at the student's current level, and that targeted recommendations point at items exercising the identified misconception. The live catalog cannot do that for most misconceptions.

The live practice catalog holds 17 exercises after reserved test items are excluded. An item is *discriminating* for a misconception when a student holding it would answer some step wrongly. Counting discriminating items per misconception and level:

| Misconception | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- |
| `NEG_TRUE_NOT_INVERTED` | 2 | 1 | 1 |
| `NEG_FALSE_NOT_INVERTED` | 3 | 1 | 2 |
| `AND_ALL_TRUE_REJECTED` | 0 | 0 | 5 |
| `AND_FALSE_OPERAND_ACCEPTED` | 0 | 0 | 3 |
| `OR_TRUE_OPERAND_REJECTED` | 0 | 0 | 1 |
| `OR_ALL_FALSE_ACCEPTED` | 0 | 0 | 3 |
| `IMP_TRUE_CASE_REJECTED` | 0 | 1 | 1 |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | 0 | 0 | 1 |
| `IFF_MATCH_REJECTED` | 0 | 0 | 2 |
| `IFF_MISMATCH_ACCEPTED` | 0 | 0 | 0 |

Sixteen of the thirty cells are empty. Every conjunction, disjunction and biconditional misconception has nothing at Level 1 or Level 2, and `IFF_MISMATCH_ACCEPTED` has nothing at any level. Because remediation stays at the student's current difficulty, a student who keeps mis-handling a biconditional at Level 2 cannot be given a single item that would expose the error.

The fix already exists and has not been run. `docs/remediation-supply-report.md` describes a template catalog of **178 items from 32 practice templates**, after the adviser's C1 exclusions and with every reserved test task removed, which fills almost every cell. It is marked "not yet populated" — no database contains template rows, only dry runs. Running `scripts/populate-template-exercises.js` before the evaluation period turns this finding into a non-issue. Verify afterwards by re-running `scripts/remediation-supply-report.js`.

Two consequences for the manuscript if you do not populate it. The AI Output Quality Rubric's Variety criterion asks whether AI exercises differ sufficiently from existing items in the question bank, which is close to meaningless against a 17-item bank. And Objective 4's claim about reducing item memorization through practice variety is not supportable at that size.

## Pre-test and post-test construction

The two forms use the **same ten formulas**, reordered, with different truth assignments. No item repeats as a formula-and-assignment pair, and no exercise ID appears in both, so this is a legitimate parallel-forms design — but it is not what a reader takes from "fixed, parallel item sets built from the same blueprint," and a panel will ask directly whether the post-test repeats the pre-test questions. Say it plainly in 3.8.3: the forms hold the same ten logical structures under different variable assignments, which holds difficulty constant between occasions.

|  | Pre-test | Post-test |
| --- | --- | --- |
| Items | 10 | 10 |
| Shared formulas | 10 of 10 | 10 of 10 |
| Shared formula + assignment | 0 | 0 |
| Shared exercise IDs | 0 | 0 |
| Difficulty levels used | Level 2 only | Level 2 only |
| Items per connective | 2 | 2 |

Two further points. **All twenty items are Level 2**, so the instrument never samples the Level 1 or Level 3 bands the system itself classifies; the sentence saying items are classified by difficulty level implies a spread that does not exist. And **two items per connective** is the arithmetic reason the per-connective mastery gain in 3.8.3 cannot be interpreted — a per-connective score can only be 0%, 50% or 100%, which is the same finding as the item-count comment in the revised manuscript, now confirmed against the published sets rather than inferred.

One design decision worth crediting in the text, because it is stronger than what the paper claims: adviser decision C1 excludes from practice every template that is identical **or logically equivalent** to a test item, and the reservation check also catches renamed variables and swapped operands. Seventeen templates are excluded on that basis. That is a better memorization control than "neither set is used in practice" suggests, and it costs you nothing to say so.

## What the manuscript already gets right

The "aligned with system" revision did most of this work. These claims were checked against the code and need no change:

- **Mastery rule.** "At least four of the five most recent scored Level 2 and Level 3 attempts are correct" matches `mastery-rules.js` exactly, including the exclusion of Level 1 attempts as evidence.
- **Difficulty drop.** Three consecutive incorrect answers lower the level by one, with a Level 1 floor.
- **Offline exercise generation.** AI variants are produced before the evaluation period, validated, and stored; nothing is generated while a student practises. This is accurate, and stronger than it reads — `createAIExerciseService` is not wired into the running server at all, so exercise generation cannot happen live even accidentally.
- **Response-time targets.** Under 2 seconds for rule-based feedback and under 5 seconds for AI feedback; the provider enforces a 4,500 ms deadline covering both of its attempts, which keeps it inside NFR-05.
- **Fail-safe behaviour.** API failure, refusal, malformed JSON, or an over-long reply all fall back to a pre-written explanation rather than showing nothing.
- **No AI during tests.** Test mode blocks practice, progress and feedback routes while a test is unfinished, and suppresses delayed feedback generated across a test boundary. The HTTP tests assert zero provider calls during a test.
- **Security.** TLS via HTTPS, JWT authentication, hashed credentials, parameterised queries, server-side API keys never exposed to the browser, rate limiting on sign-in, registration and password change, and a single backend instance because the limiter keeps counts in memory. All confirmed in `app.js`, `security/` and `render.yaml`.
- **Stack.** React 19, Tailwind 4, KaTeX, React Context, Node, Express, PostgreSQL, Render and Vercel — all match the dependency manifests.
- **Researcher role.** CTA responses are scored by privileged accounts through a server-enforced researcher check, raters cannot score their own submissions, and each rater's 48-point summary is kept separate with no averaging. This supports the two-rater ICC procedure added to the revised 3.8.3; note that `docs/cta-interface.md` states no reliability coefficient is computed by the interface, so you compute it from the exported `cta_ratings` rows.
- **Diagnostic logging.** `violation_records` stores one row per violation per attempt with a constrained identifier and JSONB evidence, so the System-Generated Diagnostic Error Log instrument added to 3.8.3 is already supported by the schema.

One caveat on the CTA. `docs/cta-interface.md` records that no production prompts, model answers, 1–4 scoring anchors or expert approval exist yet; the available instrument is a draft that is pilot-enabled for functional testing and explicitly not CVI-approved. The methodology chapter describes the CTA in the present tense as though it were established. That is normal for a methodology chapter, but the content and its expert review have to exist before the post-test.
