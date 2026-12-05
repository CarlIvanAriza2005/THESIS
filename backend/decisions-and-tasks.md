# Decisions and task list

Companion to `System vs. manuscript discrepancy scan.md`. One verdict per finding, then the work split by who does it.

Default rule: the manuscript changes, not the code. Exceptions are where the system is genuinely deficient rather than merely described wrongly, or where the fix is cheap and makes a claim real instead of weaker.

## Study design adopted (manuscript tracked changes, 2026-11-24)

This supersedes earlier plans in this file wherever they differ.

1. **One supervised session:** pre-test, practice, then the post-test immediately after.
   - There is no minimum gap between the tests. None exists in code or configuration (checked 2026-11-24), and none should be added.
   - The only ordering rule is the pre-test-first lock (patch 0004): the post-test is hidden and refused until that student has submitted the pre-test.
2. **Reviewers:**
   - The thesis adviser does the content review of all instruments (tests, questionnaires, CTA). ~~She also rates the AI outputs on the AI Output Quality Rubric.~~
   - **AI Output Quality rating dropped (author decision 2026-11-30, adviser-approved):** the AI feedback is evaluated only through the ISO/IEC 25010 questionnaires (its AI Feature Quality items). Removed: the Chapter 4 report section (formerly 4.10; the error log is now 4.10 and the effort screening 4.11), `analyze-study.js --ai-ratings`, the rating sample (`docs/ai-rating-sample/`, `docs/ai-output-rating.md`), `build-ai-rating-sample.js`, `score-rating-sample.js`, `rating-sample.js`, `score-ratings.js` and their tests. Kept: `rating-rubric.js`, whose Table 3-9 interpretation the questionnaire results use. This also supersedes the fallback-rating plan in verdict 8.
   - The three IT experts only answer the ISO/IEC 25010 expert questionnaire.
   - There is no CVI, and nothing in the repository is marked expert-reviewed.
3. **Sample:** 30 complete datasets; recruit 33-35 students.
4. **Authentication limits:** no new limits.
   - The existing scheduled evaluation window (120 logins and 60 registrations per IP per 15 minutes, at most 8 hours) and `TRUST_PROXY_HOPS=1` cover about 35 students behind one IP.
   - See `docs/deployment.md`, "Evaluation day checklist".
5. ~~**AI batch:** default split, 5 attempts per connective at Level 2 and at Level 3 (at most 50 OpenAI calls). It is not weighted toward Level 2.~~ **Cancelled (author decision 2026-11-25):** AI-generated exercises were removed from the system, and the batch was never run.
   - Under decision C1 the formal tests already use 7 of the 8 genuine two-variable truth functions.
   - So a Level 2 candidate can only be NOR-equivalent or degenerate (constant or one-variable), and only degenerate for disjunction and implication roots.

---

## Verdict table

| # | Finding | Verdict | Why |
| --- | --- | --- | --- |
| 1 | Consent mode disabled | **System** | Not negotiable. Draft document supplied; fill, publish, set mode to `required`. |
| 2 | Three pre-test items are fixtures / AI-validated | **Middle ground** | Don't replace the items. **Updated 2026-11-24 (adopted design):** the thesis adviser's content review covers them. She approved both 25-item v2 forms, including these three items, on 2026-11-24, as reported by the author. There is no expert or CVI review; the items keep their versions and are not marked expert-reviewed. |
| 3 | Practice supply: 16 of 30 cells empty | **System** | The engine genuinely cannot remediate most misconceptions. Run the template population. **Done on local `thesis_dev` 2026-11-24:** 165 template rows written (17 templates excluded by C1, 13 items already present). Visible practice went from 16 to 181, the C1 audit is clean, and only `IMP_COUNTEREXAMPLE_ACCEPTED` L1 and `IFF_MISMATCH_ACCEPTED` L1 remain empty (Level 1 cannot present them). See `docs/remediation-supply-report.md`. Written before the AI batch, so AI candidates that duplicate a template item will be rejected as catalog duplicates. |
| 4 | Only 3 AI-generated exercises exist | **System** | **Superseded 2026-11-25 (author decision):** AI-generated exercise variants are removed and AI is used only for feedback explanations. All 3 are retired, so the manuscript's Objective 4 and the AI Output Quality Rubric need to cover explanations only. Earlier: Objective 4 is about AI exercise variation; three negation items cannot carry it; generate a proper batch. |
| 5 | ERD claims an `is_ai_generated` column | **Manuscript** | Redraw the ERD without it. **Updated 2026-11-25:** the ERDs in `docs/figures/` no longer draw `ai_generation_logs`, which keeps historical rows only. |
| 6 | ERD claims AI_FEEDBACK stores "the prompt used" | **Manuscript** | Rename to `feedback_request_logs`, drop "the prompt used", add `prompt_version`, provider, model, outcome. Storing full prompts would bloat the table for no research value. |
| 7 | Exercise prompt output format described wrongly | **Manuscript** | One sentence: the JSON is `formula`, `variableAssignment`, `proposedCorrectValue`. |
| 8 | Fallback explanations called "reviewed" | **Middle ground** | **Updated 2026-11-24 (adopted design):** have the thesis adviser rate the ten fallback explanations alongside the AI outputs (same rubric, same sitting, ten extra items). That makes them adviser-reviewed, not expert-reviewed, and gives the AI-versus-prewritten quality comparison for Objective 3(c). Then record the adviser's review in `reviewed-feedback.js`; `expertReviewed` stays `false` (CC-5). |
| 9 | CLT section claims difficulty adapts to cognitive capacity | **Manuscript** | Say difficulty is reduced on repeated failure and never raised automatically, and that students select their own exercises. Adding a promotion path is an engine change this close to collection. |
| 10 | Adaptability Score not implemented | **Manuscript** | Replace it in 3.6.4 and 3.8.3 with the per-misconception episode metrics the system already exports. Those are a better finding: they show whether a specific misconception stopped recurring. |
| 11 | 35-word cap on AI feedback undocumented | **Manuscript** | Add one sentence. It is a design decision worth owning, and it bears on the rubric's Clarity criterion. |
| 12 | Pre/post use the same ten formulas | **Manuscript** | State it plainly: same ten structures, different variable assignments, which holds difficulty constant between occasions. |
| 13 | All twenty test items are Level 2 | **Manuscript** | Defensible as designed: mastery evidence only counts Level 2 and above, so testing at Level 2 is coherent. Say that instead of implying a spread across levels. |
| 14 | Two items per connective | **System (author decisions 2026-11-23, 2026-11-25)** | **Now 15 items (author decision changed 2026-11-25):** `pretest-v5` / `posttest-v5` are the ten v1 items plus five Level 3 items from v2, three per connective (see "Test sets v5" below); v4 retired, not edited. **Before that, on 2026-11-25: 20 items:** `pretest-v4` / `posttest-v4` are the 15 Level 2 items of v3 plus five Level 3 items from v2, four per connective (see "Test sets v4" below). **Earlier on 2026-11-25 (author decision):** the forms became 15 items, Level 2 only, three per connective, because the adviser said the 25-item tests were too long: the ten v1 items plus five new Level 2 items (`src/config/test-items-v3.js`, `docs/test-sets-v3.md`), published as `pretest-v3` / `posttest-v3` on local `thesis_dev`, retiring v2. **15-item Level 2 tests published by the author on 2026-11-25 (tests were too long).** No adviser approval is recorded for the five new items. The planned English test section is cancelled. Earlier: extended to 25 items per form, five per connective: the ten v1 items plus fifteen Level 3 items (`src/config/test-items-v2.js`, `docs/test-sets-v2.md`). Both 25-item forms approved by the thesis adviser, Joanna Victoria Saga Pitao, on 2026-11-24 via chat, as reported by the author. Published as `pretest-v2` / `posttest-v2` on local `thesis_dev` on 2026-11-24; v1 retired there. Under the adopted design the adviser's content review is the instrument review (no CVI); the 10-student pilot is cancelled (author decision 2026-11-25: no pilot group); KR-20 and Cronbach's alpha come from the study sample. See "Test sets v2: approval record" below. |
| 15 | CTA percentage floor | **Done (system)** | Rescaled from the floor, committed as `5b22b19` and `b9f021f`. Manuscript 3.8.3 already matches. |
| 16 | CTA omits the biconditional | **Manuscript** | Scope the claim: the transfer task samples four of the five connectives. Changing the instrument means another adviser content review. |
| 17 | CTA instrument is `pending-expert-review` | **System / process** | **Updated 2026-11-24 (adopted design):** the thesis adviser does the CTA content review; there is no CVI. **Status added 2026-11-24:** `adviser-approved` (migration 013) is accepted for research use exactly like `expert-approved`, by `publish-cta-instrument.js`, the student and submission filters, and the status stored on submissions. `pending-expert-review` stays the pilot status, with the neutral student notice "Pilot task content: pending review". **Published 2026-11-24 on local `thesis_dev`:** `cta-adviser-v1` (`docs/cta-adviser-v1.json`), the draft's three tasks and descriptors unchanged, `reviewStatus: adviser-approved`. Its reviewReference reads "Content review by thesis adviser Joanna Victoria Saga Pitao, 2026-11-24, as reported by the author". `cta-author-draft-v1` keeps `pending-expert-review` but has `pilot_enabled=false`, so students are offered only `cta-adviser-v1`; its one earlier pilot submission is kept and stays pilot data. Production gets both through the content copy. Pilot-flagged data is not research data. **Superseded 2026-11-25:** `publish-cta-instrument.js`, `setup-cta-pilot.js` and `grant-researcher.js` are deleted. The CTA is now ordered multiple choice, `cta-ordered-choice-v2`, `author-reviewed` with the adviser's review pending; `cta-adviser-v1` and the draft are retired (see "CTA as ordered multiple choice" below). |
| 18 | Paper says Bcrypt, dependency is `bcryptjs` | **Manuscript** | One word. |
| 19 | `.env.example` stale approval comment | **Done (system)** | Committed as `9bab83a`. |
| 20 | Legacy unused `cta_scores` table | **Neither** | Leave it. Just export from `cta_ratings`, not `cta_scores`. |

Count: eleven manuscript-only, four system, two middle ground, two already done, one no-op.

---

## For Claude Code

Short, because most of what remains is writing and process rather than code. Run these one at a time, reviewing between.

**CC-1 — Dry-run the template population.** From `backend/`, `node --env-file=.env scripts/populate-template-exercises.js`. Default is a read-only transaction. Report the per-cell plan: templates applicable, items available, duplicates skipped, templates excluded by C1. Do not pass `--write`.

**CC-2 — Write the template population,** after reviewing CC-1's plan and deciding whether to cap with `--per-cell N`. Then regenerate coverage with `scripts/remediation-supply-report.js` and diff it against `docs/remediation-supply-report.md`.

**CC-3 — ~~Dry-run the AI exercise batch.~~ Cancelled 2026-11-25:** AI exercise generation was removed. The original task was: Inspect `scripts/populate-exercise-batch.js` and report what it would call, how many requests, and against which connectives and levels, *before* running anything. This one spends money and writes to the catalog.

**CC-4 — Place the consent document.** Save the completed `research-consent.json` to `backend/config/research-consent.json`, set `RESEARCH_CONSENT_FILE=config/research-consent.json` in `.env.example`, and change `RESEARCH_CONSENT_MODE` to `required` in `render.yaml`. Do not invent any content in the JSON.

**CC-5 — After the adviser's rating session only:** record the adviser's review of the fallback explanations in `config/reviewed-feedback.js` (a `reviewReference` and an adviser-reviewed status) and bump `FALLBACK_VERSION`. `expertReviewed` stays `false`: no expert review takes place (adopted design, 2026-11-24). Not before the review actually happens.

Standing constraints: never read or commit `backend/.env`; never write to the Render database without asking; follow the repo convention of recording authorization on policy changes and never invent an approval.

**Blocker:** Node is not installed on the working machine. CC-1 through CC-3 cannot run until it is. Install Node 20+ and run the full `node --test` suite across `backend/tests/` first, to confirm the baseline passes before changing data.

---

## Test sets v2: approval record

- **Approved:** the two 25-item forms `pretest-v2` and `posttest-v2`, exactly as published (formulas, truth-value assignments and item order in `docs/published-test-sets-v2.json`).
  - Positions 1-10 of each form: the ten published v1 items, unchanged (exercise IDs in `docs/published-test-sets.json`; versions `ai-rule-validated-v2`, `manual-test-v1`, `author-reviewed-28-v1`, `approved-test-variant-v1`).
  - Positions 11-25: the fifteen Level 3 items `neg-t1`-`neg-t3`, `and-t1`-`and-t3`, `or-t1`-`or-t3`, `imp-t1`-`imp-t3`, `iff-t1`-`iff-t3` from `backend/src/config/test-items-v2.js`, version `test-item-l3-v1` (exercise IDs in `docs/published-test-sets-v2.json`).
- **By whom and when:** Approved by the thesis adviser, Joanna Victoria Saga Pitao, on 2026-11-24 via chat, as reported by the author. No written sign-off is held in the repository.
- **What it is:** adviser approval of the forms. It is **not** an expert review: no item is marked expert-reviewed and no item version changed. Pre-test items 1, 4 and 7 keep their `ai-rule-validated-v2` / `manual-test-v1` versions (finding 2).
- **Reviewers (adopted design, 2026-11-24):** the thesis adviser's content review is the review of these forms. There is no CVI, and the three IT experts answer only the ISO/IEC 25010 expert questionnaire.
- **Pilot cancelled (author decision 2026-11-25):** no pilot group; internal consistency (KR-20) comes from the study sample.
- **Publication:** `publish-test-sets-v2.js --write --allow-v1-sessions` on local `thesis_dev` only, 2026-11-24 (the four v1 sessions there are the author's development accounts). `reserved_test_items` now covers all 50 items, and none appears in practice. Production gets them through the content copy.

## Test sets v3: 15 items (author decision 2026-11-25)

- **Decision (author, 2026-11-25):** 15 items per form, Level 2 only, because the thesis adviser said the 25-item tests were too long. The English test section is cancelled.
- **Forms:** positions 1-10 are the ten v1 items, in their v1 order, with the same exercise IDs; positions 11-15 are five new Level 2 items, version `test-item-l2-v1` (`backend/src/config/test-items-v3.js`): neg-l2 ¬(p↔q), and-l2 ¬(p∧q)∧p, or-l2 ¬p∨¬q, imp-l2 ¬q→¬p, iff-l2 ¬p↔¬q. Three items per connective; 8 of 15 answers true on each form; no task on both forms; each pre/post pair shares formula and root case. Each new formula is equivalent only to existing test items or to templates C1 already excludes, so no practice item becomes newly excluded (the dry run on `thesis_dev` found 0 of 234 active practice items newly excluded).
- **Status:** 15-item Level 2 tests published by the author on 2026-11-25 (tests were too long). This is the author's decision; no adviser or expert approval of the five new items is recorded.
- **Publication:** `scripts/publish-test-sets-v3.js --write --allow-v2-sessions` on local `thesis_dev` (localhost) on 2026-11-25: 10 new exercise rows, 10 reservations (60 in total), `pretest-v3` / `posttest-v3` created (15 items each), `pretest-v2` / `posttest-v2` retired. The 8 v2 sessions there (5 browser-spec `e2e-test-` accounts, 3 other local accounts, none with a research-consent record) keep resuming; the v2 Level 3 reservations stay. Practice still shows 181 items, none of them a test item. Recorded in `docs/published-test-sets-v3.json`. Production gets v3 through the content copy.
- **C1 protected set:** now 60 items (the v1 + v2 items plus the ten new v3 tasks), used by template storage and the audits (and, until 2026-11-25, by the removed AI batch and AI exercise storage).
- **Consent:** `consent-v2` (2026-11-25) replaces only the procedures text (15-question tests, short guide first); every other field is unchanged; still published. Students who accepted consent-v1 are asked to accept again.
- **Analysis:** `scripts/analyze-study.js` reads each form's item count and items per connective from the data; per-connective results are descriptive only (no significance tests with 3 items each).

## AI used only for feedback explanations (author decision 2026-11-25)

- **Decision (author, 2026-11-25):** AI-generated exercise variants are removed from the system, and AI is used only for feedback explanations. The AI exercise batch is not run.
- **Retired:** every `ai-rule-validated-*` exercise, with `retired_reason` `ai-exercises-removed-2026-11-25`.
  - The retirement is listed in `src/config/retired-practice-exercises.js` (`RETIRED_PRACTICE_VERSIONS`) and applied with `scripts/retire-practice-exercises.js --write`. It covers every database seeded from these sources.
  - On local `thesis_dev` it retired 3 rows. Practice now serves 179 exercises (14 author-written, 165 template-generated) and no AI exercises.
  - Rows and attempt history are kept.
- **Test item:** one retired row, `¬(p -> q)` p=T q=F, is also pre-test item 1 of the published forms (v1 to v5). It was AI-generated in September, rule-validated, and approved by the adviser within the v2 forms.
  - Tests use their own snapshot, so the test is unchanged and still contains the item; published test items are not changed.
  - Retiring the row only keeps it out of practice, where it never appeared anyway because it is a reserved test item.
- **Code removed:**
  - `AIExerciseService`;
  - `generateExerciseVariant` in the three providers;
  - `buildExercisePrompt`;
  - the AI candidate storage (`store-exercise-candidate.js`);
  - `scripts/populate-ai-exercise-batch.js` and `scripts/populate-exercise-batch.js`;
  - the batch-output redaction;
  - the old rating-sample builder (`build-rating-sample.js`, which needed AI exercises);
  - their tests. There were no npm scripts for them.
- **Kept, and why:**
  - **`exercise-candidate-validator.js`:** template generation and `seed-author-exercises.js` use it. Its tests moved to `tests/unit/exercise-candidate-validator.test.js`.
  - **`existingExerciseItems`:** template storage uses it; it moved to `existing-exercise-items.js`.
  - **The manual exercise fixtures:** seeding and the C1 checks use them.
  - **`protected-test-items.js`:** templates, the audits and the content copy use it.
  - **The AOQS rubric module and scorer**, which are still used to rate the explanations.
  - **The migrations and the `ai_generation_logs` table**, which holds historical rows only; no destructive migration.
- **Rating sample:** `docs/ai-rating-sample/` held 30 AI feedback explanations, built with `scripts/build-ai-rating-sample.js`. Removed on 2026-11-30 together with the AI Output Quality rating (see below).
- **Figures:** `AIExerciseService` is gone from the class diagrams, and `ai_generation_logs` from the ERDs; it is listed as historical in `docs/figures/README.md`.

## Read-only admin dashboard (author decision 2026-11-25)

- **Role:** migration 016 adds `admin_accounts`.
  - Admin accounts are created with `npm run admin:create -- --email …`. The password comes from `ADMIN_PASSWORD` in `backend/.env` and is hashed with bcrypt. The script is idempotent and refuses an email that belongs to a student.
  - Admins see only `/admin`; the API answers 403 `ADMIN_ACCOUNT` on every student route.
  - Students get 403 on every admin route, and the `/admin` page tells them it is for the research team only. Signed-out requests get 401.
- **Pages:**
  - **Participants:** by code, refreshed every 30 s: consent, pre-test, practice attempts, post-test, CTA, pre %, post %, gain.
  - **Misconceptions:** top codes with titles from `misconception-titles.js`, overall and per connective, counted separately for pre-test, practice and post-test.
  - **Mastery:** per connective.
  - **CTA:** mean raw score and CTA%, bands, and mean level per question, hardest first.
  - **Student detail:** practice attempts and mastery per connective, and mistake codes by phase.
- **Same numbers as the analysis:** every figure comes from `analyzeStudy`. A test runs `scripts/analyze-study.js` on the research export of the same database and checks that pre/post/gain per participant, the CTA figures and mastery are identical.
  - The research export and `analyzeStudy` gained what the dashboard needs: `test-violations.csv` (mistake codes found in the pre-test and post-test), `mastery.csv`, `practice-by-connective.csv`, per-participant scores, mean CTA raw score, mean level per CTA question, and mistakes by phase.
- **Exclusions:** admin accounts are never exported. Test accounts are in no statistic and no list.
- **Codes only:** `students.participant_code` (migration 016) is recorded by `participants:create`. An account without a code shows a stable pseudonym. No names or emails are shown.
- **Read-only:** every admin route is GET only (other methods answer 405), and the data is read in one READ ONLY transaction. A test confirms no table changes.

## Test sets v5: 15 items (author decision changed 2026-11-25)

- **Decision (author, 2026-11-25, replacing the 20-item v4):** 15 items per form.
  - Positions 1–10 are the ten v1 items, unchanged.
  - Positions 11–15 are five Level 3 items from `test-items-v2.js` with their v2 pre-test and post-test values: neg-t1, and-t1, or-t1, imp-t1 and iff-t1.
  - Order of positions 11–15: pre-test neg-t1, and-t1, or-t1, imp-t1, iff-t1; post-test iff-t1, or-t1, neg-t1, imp-t1, and-t1.
  - The five v3-only Level 2 items are dropped (`backend/src/config/test-items-v5.js`, `docs/test-sets-v5.md`).
- **Versioning:** v4 had already been published, so v5 is a new immutable pair. It retires v4 (v3 was already retired), and no published set is edited.
- **Review status:**
  - All 15 items of each form, with these values, were on the v2 forms the thesis adviser approved on 2026-11-24, as reported by the author ("Test sets v2: approval record"): the ten v1 items and these five Level 3 items.
  - The 15-item selection is the author's decision. No adviser approval of v5 is recorded.
- **Rules (tested; publication refuses otherwise):**
  - 8 true / 7 false per form (truth evaluator);
  - 15 distinct tasks per form and no pre/post overlap (reservation identity);
  - the Level 3 items are not equivalent to any other test item, and the only formula-level equivalences are three pairs among the v1 items, already on v1;
  - every related practice template is already excluded by C1;
  - the C1 protected set already covers all 15 items;
  - the post-test lock and the practice lock work with v5.
- **Publication:** `scripts/publish-test-sets-v5.js --write --allow-v4-sessions` on local `thesis_dev` on 2026-11-25:
  - `pretest-v5` / `posttest-v5` were created with 15 items each, and v4 was retired, unchanged;
  - 0 new exercise rows, 0 new reservations (60 in total), 8 true answers per form, 0 practice items newly excluded, and a clean C1 audit;
  - the 2 v4 sessions were `e2e-test-` accounts.
  - Recorded in `docs/published-test-sets-v5.json` and `docs/test-sets-v5.md`. Nothing was written to Render.
- **Analysis:** `analyze-study.js` reports KR-20 over 15 items, per connective (3 items, descriptive), and per level (Level 2 /10, Level 3 /5, descriptive) beside the totals. Effort screening is unchanged.
- **Consent wording (open):** with 15 questions per test, `consent-v2`'s "15-question pre-test" and "15-question post-test" are accurate again. Its "three short written tasks" still describes the earlier open-response CTA, which is now 12 multiple-choice questions. The consent file is not changed without the author's wording.

## Test sets v4: 20 items (author decision 2026-11-25; superseded the same day by v5)

- **Decision (author, 2026-11-25):** 20 items per form.
  - Positions 1–15 are the 15 Level 2 items of v3, unchanged.
  - Positions 16–20 are five Level 3 items reused from `test-items-v2.js`, one per connective, with their v2 pre-test and post-test values: neg-t1, and-t1, or-t1, imp-t1 and iff-t2.
  - Order of positions 16–20: pre-test neg-t1, and-t1, or-t1, imp-t1, iff-t2; post-test iff-t2, or-t1, neg-t1, imp-t1, and-t1 (`backend/src/config/test-items-v4.js`, `docs/test-sets-v4.md`).
- **Review status:**
  - The five Level 3 items, with these values, were part of the v2 forms the thesis adviser approved on 2026-11-24, as reported by the author ("Test sets v2: approval record").
  - The Level 2 items are recorded as in v3, with no adviser approval recorded for the five v3 items.
  - The 20-item forms are the author's decision. No adviser approval of v4 is recorded.
- **Rules (tested; publication refuses otherwise):**
  - 10 of 20 answers true per form (truth evaluator);
  - 20 distinct tasks per form and no pre/post overlap (reservation identity);
  - the Level 3 items are not equivalent to any other test item;
  - every related practice template is already excluded by C1;
  - the C1 protected set (60 tasks) already covers all 20 items, so no practice item is newly excluded;
  - the post-test lock and the practice lock work with v4.
- **Publication:** `scripts/publish-test-sets-v4.js --write --allow-v3-sessions` creates `pretest-v4` / `posttest-v4` and retires v3. v3 sessions keep resuming.
  - Published on local `thesis_dev` on 2026-11-25: 0 new exercise rows, 0 new reservations (60 in total), 10 true answers per form, 0 practice items newly excluded, and a clean C1 audit.
  - The 12 v3 sessions there are local testing (9 `e2e-test-`, 1 other local account, 1 pre-created participant account); none has a consent record.
  - Recorded in `docs/published-test-sets-v4.json` and `docs/test-sets-v4.md`. Nothing was written to Render.
- **Analysis:**
  - `test-items.csv` has a `level` column;
  - `analyze-study.js` reports KR-20 over 20 items, per connective (4 items, descriptive), and per level (Level 2 /15, Level 3 /5, descriptive) beside the totals;
  - effort screening is unchanged: 3 s plus 1 s per step covers the new items, at 5 s and 4 s.
- **Superseded by v5** (author decision changed 2026-11-25): back to 15 items. See "Test sets v5" above.

## No pilot; rule-based effort thresholds (author decision 2026-11-25)

- **No pilot group.** The 10-student pilot is cancelled. KR-20 (tests) and Cronbach's alpha (questionnaires) come from the study sample.
- **Response Time Effort thresholds are rule-based:** a response is a rapid guess when its active time is under 3 seconds plus 1 second per intermediate step of that item. RTE = share of a participant's timed items at or above the threshold; flagged when RTE < 0.90 on either test, or when a test's answers are all the same or strictly alternating.
- RTE uses active on-screen time per question. The export no longer takes `--pilot-accounts`, and `analyze-study.js` no longer takes `--pilot`; `--test-accounts` stays. Method: `docs/chapter4-effort-screening.md`.

## Effort threshold base 2 s (author decision 2026-11-29)

- The rapid-guess threshold is now **2 s plus 1 s per intermediate step** (was 3 s + 1 s): `RTE_BASE_MS = 2000` in `src/analysis/effort.js`. Rationale, the alternatives compared and the effect on the study data: `docs/chapter4-effort-screening.md`.

## IT experts and questionnaire reliability (author decisions 2026-11-25)

- **Three IT experts instead of five.** Criteria: 3+ years teaching computing courses, OR 3+ years of software development with a computing degree. They answer only the ISO/IEC 25010 expert questionnaire.
- **Cronbach's alpha only for the student questionnaire** (from the study sample); the expert questionnaire is reported with weighted means only (`scripts/analyze-study.js`, report 4.9).

## Critical thinking removed (adviser decision 2026-12-05)

The adviser removed the critical-thinking part of the study throughout. This supersedes "CTA as ordered multiple choice" below and Objective 5.

- **Students:** no CTA tasks. The post-test results page has no "Continue to CTA tasks" link, Home never suggests the tasks, and the step tracker is Consent → Pre-test → Practice → Post-test. The `/api/v1/cta` routes and the CTA page are deleted.
- **Title:** "and Critical Thinking Skills" is dropped from the site title and the consent form; the landing page's "Why it matters for critical thinking" section is gone.
- **Consent:** `consent-v5` removes the tasks from the procedures and the data-use text. Its hash differs, so every student, including those who agreed to v4, clicks "I agree" once more; v4 records stay.
- **Admin and analysis:** no CTA tab, column or summary rows. The Chapter 4 report has no CTA section and no Objective 5 (gain vs CTA%). A complete dataset is now pre-test and post-test. Later sections are renumbered: questionnaires 4.7, error log 4.8, effort 4.9.
- **Stored data kept:** the CTA tables, any answers in them, the export's `cta_responses.csv` (archive only), the domain/persistence CTA modules and the publication scripts are untouched and unused.
- **Manuscript (author):** remove critical thinking from the title, objectives (Objective 5), the CTA instrument, its rubric and bands, and the related Chapter 3 and 4 sections.

## CTA as ordered multiple choice (author decision 2026-11-25)

**Superseded 2026-12-05: the CTA was removed (see above).**

- **Decision (author, 2026-11-25):** the CTA becomes ordered multiple choice, scored automatically. There are 3 tasks with 4 questions each, one question per criterion. Each question has exactly 4 options, and each option carries a rubric level from 1 to 4. The content is `docs/cta-ordered-choice-v2.json`, saved exactly as the author supplied it.
- **Review status:** `author-reviewed`, reviewed by the author on 2026-11-25. **The adviser's review is pending.** No adviser approval, name or date is recorded. The status can be changed later with `scripts/set-cta-review-status.js`, once an actual review has taken place.
- **Publication:** migration 015 adds `format`, `content` and `retired_at` to `cta_instruments`, plus the `cta_choice_attempts` and `cta_choice_answers` tables. On 2026-11-25 `scripts/publish-cta-ordered-choice.js --write` was run on local `thesis_dev` (localhost). It published `cta-ordered-choice-v2` and retired `cta-adviser-v1` and `cta-author-draft-v1`. Nothing was written to Render; production needs migrations 014 and 015 and gets the instrument through the content copy.
- **Student screen:**
  - one question per screen, with the task scenario and code block above it;
  - options shuffled per student, and the order shown is stored;
  - every question required;
  - answers locked once the student continues (no back button; the server refuses changes);
  - submit at the end, and no score shown.
- **Scoring:** the criterion score is the chosen option's level, looked up by option id. `taskTotal` and `summarizeCTA` compute the raw total (12–48) and CTA% = (raw − 12) / 36 × 100. The bands are unchanged. Scoring happens on submit, with no rater step.
- **Rater flow removed:** the researcher scoring screen, the `/research` CTA routes and the open-response submission route are gone, and researcher accounts are no longer needed. The old open-response tables and rows remain readable.
- **Effort and analysis:**
  - Seconds per question are recorded, and an answer under 5 s is a rapid guess.
  - A participant is flagged when CTA RTE < 0.90 or they chose the same displayed position on all 12 questions. The CTA is reported with and without flagged participants.
  - The ICC is dropped. Cronbach's alpha is computed over the 12 items.
  - The export writes `cta_responses.csv` (participant code, task, question id, option id, level, displayed position, seconds). There is no `cta_key.csv`.
  - Details are in `docs/cta-interface.md`.

## Pre-created participant accounts (author decision 2026-11-25)

- **Decision (author, 2026-11-25):** students do not register; the researchers pre-create the participant accounts.
- **Accounts:** `npm run participants:create` (`scripts/create-participants.js`) creates 35 accounts by default, Student1@gmail.com to Student35@gmail.com, with display name "Student" for all and participant codes Student1 to Student35. Arguments override the defaults.
  - The shared password comes from `PARTICIPANT_PASSWORD` in `backend/.env` only. It is hashed with the existing bcrypt code and never printed or committed.
  - Existing emails are skipped.
  - Display names need not be unique, so no number is appended.
- **No email is ever sent** to these addresses. The system has no verification, password reset or notification mail; its only outbound calls go to OpenAI.
- **Files (gitignored `backend/private/`):**
  - `participants-<date>.csv`: email and participant code;
  - `slips-<date>.html`: 10 slips per A4 page with the site URL, the email, the password and the instruction "Sign in, tick the consent box, then start the pre-test. Use Student__ (your number) as your Respondent code in the questionnaire."
- **Consent:** the existing consent gate applies. With `RESEARCH_CONSENT_MODE=required`, a new participant cannot reach the pre-test before accepting consent.
- **`STUDENT_SELF_REGISTRATION`** (default `true`): when `false`, sign-up is rejected (403 `REGISTRATION_CLOSED`) and the register page says "Use the account on your slip."
- **Still to set for the study:** `STUDENT_SELF_REGISTRATION=false` on the deployed backend. It is not yet in `render.yaml`.

## Practice items retired (decision C1)

| Retired | Item | Reason | Decided |
| --- | --- | --- | --- |
| 2026-11-24 | `p→q` with p = T, q = T (`author-reviewed-28-v1`, `docs/author-exercises-28/input.json` row 19; row `d3dcfe3c` on `thesis_dev`) | Fails adviser decision C1: identical to the formula of pretest-v2 #4 and logically equivalent to pretest-v2 #8 and posttest-v2 #1 and #10. It predated C1, which first covered templates only. | Author |

- **Mechanism:** `exercises.retired_at` and `retired_reason` (migration 012, mirroring the test-set retirement of migration 011). A retired item is not listed, cannot be opened, and refuses new attempts. Its row and attempt history are kept (0 attempts on `thesis_dev`).
- **Source of truth:** `backend/src/config/retired-practice-exercises.js`, applied with `scripts/retire-practice-exercises.js` (dry run by default; `--write` on `thesis_dev` 2026-11-24). Production receives the retired row through the content copy.
- **Enforcement:** decision C1 now holds for practice items of every origin, not only templates.
  - `tests/unit/practice-c1.test.js` fails if any active item in the committed sources (author items, templates, manual fixtures, stored AI items) shares or is equivalent to a test formula.
  - `scripts/c1-practice-audit.js` checks a live database.
  - `copy-content-to-production.js` refuses to copy a catalog that fails the audit.

## For you and your adviser

1. Fill the eight placeholders in `research-consent.json`, confirm the retention period, and confirm you can honour deletion on request.
2. Book the adviser's review and rating session. It covers:
   - the AI output rating on the rubric (30 explanations, 30 exercises);
   - the ten fallback explanations, on the same rubric;
   - the content review of the questionnaires and the CTA instrument (now `cta-ordered-choice-v2`, author-reviewed on 2026-11-25, adviser review pending). The v2 tests were already approved on 2026-11-24.

   Separately, the three IT experts answer only the ISO/IEC 25010 expert questionnaire.
3. Fix the evaluation session date and set the authentication window for it (`docs/deployment.md`, "Evaluation day checklist").
4. ~~Run the 10-student pilot and compute KR-20 before the main administration.~~ Cancelled (author decision 2026-11-25): no pilot; KR-20 and alpha come from the study sample.

## Manuscript edits still outstanding

The revised manuscript already covers sample size, the statistical treatment, the Objective 1 instrument, the TAM removal, ethics, and the CTA formula. Still to write, from the table above: items 5, 6, 7, 9, 10, 11, 12, 13, 14, 16 and 18. All are description changes, none needs new data, and the evidence for each is in the scan document.

## Profile and session security (author decision 2026-11-30)

- **School/section kept on profile save:** the profile page sends only the name; a save without `schoolSection` now keeps the stored value (an explicit empty value still clears it). The field stays off the sign-up and profile pages, as before.
- **Session revocation (migration 018, `students.token_version`):** sign-in tokens still have no expiry (2026-11-26), but each token carries the account's token version and is refused once the version changes. A password change adds 1 (other devices are signed out; this device receives a new token), and `POST /api/v1/session/revoke` ("Sign out of all devices" on the profile page) adds 1 for every session, this one included. Tokens issued before 018 count as version 0. A failed version lookup is a 500, never a sign-out.
- **Profile page:** Show/Hide buttons on the password fields, a live "Passwords match" check, the 12-character rule stated above the fields, and a "Signed-in devices" section with a confirm step.
- Tests: `tests/integration/account-features.test.js` (3 new), `frontend/tests/design-features.spec.js` (2 new).

## Practice verdict when a step is wrong (evaluator feedback, 2026-12-01)

- **Problem (1st evaluator, Primary Concern 1):** a practice answer with the right final value but a wrong intermediate step was headed "Correct" while the AI explained the step mistake. Cause: `isCorrect` compares the final value only, while the explanation runs whenever the rule engine finds a violation.
- **Fix:** scoring is unchanged (final value only, as during data collection, so the Chapter 4 data still matches). The submit response adds `hasStepErrors`; the result pop-up then reads "Final answer correct, but a step is wrong", marks the wrong step, labels the explanation "What went wrong in my steps?", and the next-step message says to check that step (also on a retry, where it no longer says "You corrected your answer"). The guided demo already checked every step.
- Not done: the evaluator's stricter option (any wrong step makes the attempt incorrect). It would change mastery counting after data collection.
- Tests: `tests/integration/auth-persistence.test.js` (response keys), `frontend/tests/exercise-screen.spec.js` (1 new).

## Depth, card transitions and Reduce motion (evaluator feedback, 2026-12-01)

- **Look only; no layout or size changes.** Soft shadows on white cards, answer buttons and the main button; answer buttons lift 1px on hover.
- **Pop-in:** each new practice step, test question and result pop-up fades in from 97% to full size in about 0.2 s. There is no pop-out: the old card is simply replaced, which keeps it simple, as asked.
- **Reduce motion:** a checkbox in a new "Display" section on the Profile page, saved on this device (`localStorage`). It turns off the pop-in and hover lift; the device's own reduced-motion setting does the same.
- The pre-/post-test data was collected before this change, so the study timings are not affected.
- Tests: `frontend/tests/exercise-screen.spec.js` (2 new); `practice-drafts.spec.js` now clicks the exact "Sign out" button (the profile has "Sign out of all devices" since 2026-11-30).

## One colour palette (evaluator feedback, 2026-12-01)

- **Problem:** 56 hand-picked colours (about 10 near-identical dark greens, about 12 greys) mixed with Tailwind's warm "stone" greys and bluish "emerald" green, so links and buttons were two different greens and text greys did not match.
- **Fix:** one palette at the top of `frontend/src/styles.css`: `brand` (green, 11 shades), `ink` (green-tinted greys, 10), `danger` (wrong/errors) and `amber` (warnings/highlights). Tailwind's stone, emerald and red classes now point at these, and every hand-picked colour in the CSS and the pages was replaced (59 in CSS, 7 in pages). Same green identity, no layout or size changes.
- **Contrast:** every text/background pair checked against WCAG AA (4.5:1); the lowest is 5.02 (amber highlight on white). The learning-history dates were 2.6:1 and now use the 5.4:1 grey. The TRUE value chip now uses the brand green instead of a separate bright green.
- The only hex code left outside the palette is the KaTeX formula highlight (`#b45309` = amber-700), since KaTeX needs a literal colour.

## Border colours for non-text contrast (2026-12-01)

- Three border colours in `frontend/src/styles.css`: `--border` #8a8f88 (3.09:1 on the page background, 3.30:1 on white) for page-level dividers and card edges; `--border-strong` #7d847c (3.60:1 / 3.84:1) for inputs, answer buttons, outline buttons and focus rings; `--border-subtle` #c4c0ba (1.70:1) for decorative dividers inside a card and key caps only.
- Reason: WCAG 1.4.11 (non-text contrast, 3:1). Before, input and answer-button borders were 1.47:1 and the focus ring 2.84:1, both below 3:1.
- Tailwind `border-stone-100/200/300` now map to subtle/border/strong; elements with a bare `border` class get `--border`. Accent borders (emerald) and the borders on the dark landing panel are unchanged.

## Practice answers survive a page refresh (bug fix, 2026-12-01)

- **Problem:** refreshing in the middle of a practice exercise lost every chosen answer and went back to step 1, although the page says selections are kept. Practice drafts were kept in memory only. Choosing an answer also saved the draft inside a React state update ("Cannot update a component while rendering a different component").
- **Fix:** drafts are kept in the browser tab (`sessionStorage`, `frontend/src/api/practice-draft-store.js`), keyed by student and exercise, like the test answers. They are cleared when the answer is checked and on sign-out, and another student on the same tab still starts empty. The exercise reopens at the first unanswered step (the final step when all are answered). The draft is now saved outside the state update. Nothing is sent to the server before "Check answer", as before.
- Tests: `frontend/tests/practice-drafts.spec.js` (1 new); `ux-restyle.spec.js` now expects a fully answered exercise to reopen on the final step.

## Demonstration session: assessments switch and load test (2026-12-03)

- **`ASSESSMENTS=off`** (default `on`): no new pre-test, post-test or CTA; practice opens without the pre-test; Home hides those steps. A test already in progress can be finished. Not for study data collection.
- **Database pool:** waits up to 14 s for a connection (was 5 s), keeps idle connections 5 minutes (was 10 s), and a dropped idle connection no longer ends the server. `DB_POOL_MAX` sets the size (default 10).
- **`scripts/load-test.js`**: simulated class, `e2e-test-s1..` accounts only. Development machine, throwaway database, about 90 ms added database delay, 50 students: sign-ins spread over 4 minutes had no failed requests (check answer median 2.27 s, slowest 2.75 s). Sign-ins over 1 minute without the added delay had 27 timeouts in one run; with it, none but answers took up to 12.5 s. Not a Render measurement.
- **Known limit, not changed:** password checking (bcryptjs) runs on the main thread, so many sign-ins at once delay everyone.
- Tests: `tests/integration/assessments-off.test.js` (4 new).

## One-click sign-in and native bcrypt (author decision, 2026-12-03)

- **Tests stay on:** the author decided the pre-test, post-test and CTA remain throughout; `ASSESSMENTS=off` exists but is not used.
- **`QUICK_SIGN_IN=on`** (default `off`): Sign in needs no email or password. `POST /auth/quick` creates an account with the next number as participant code, shown on the admin dashboard. It has its own limit of 60 per 15 minutes per network, on any date (author decision: the session date is not known); password sign-in and sign-up limits are unchanged. Consent is unchanged.
- The browser remembers the account until sign-out, which asks first because the account cannot be reopened. Use one computer or browser per student. A different browser gives a new number and a second pre-test, so check for duplicates before analysis.
- **Passwords:** `bcryptjs` replaced by native `bcrypt` (same hashes, cost 12, one check at a time).
