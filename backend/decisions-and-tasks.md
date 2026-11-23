# Decisions and task list

Companion to `System vs. manuscript discrepancy scan.md`. One verdict per finding, then the work split by who does it.

Default rule: the manuscript changes, not the code. Exceptions are where the system is genuinely deficient rather than merely described wrongly, or where the fix is cheap and makes a claim real instead of weaker.

---

## Verdict table

| # | Finding | Verdict | Why |
| --- | --- | --- | --- |
| 1 | Consent mode disabled | **System** | Not negotiable. Draft document supplied; fill, publish, set mode to `required`. |
| 2 | Three pre-test items are fixtures / AI-validated | **Middle ground** | Don't replace the items — have all ten reviewed by the five-expert panel as they stand, in the same sitting as the AI output rating. Cheaper than republishing the set, no ID churn, and it makes "researcher-validated" true. |
| 3 | Practice supply: 16 of 30 cells empty | **System** | The engine genuinely cannot remediate most misconceptions. Run the template population. |
| 4 | Only 3 AI-generated exercises exist | **System** | Objective 4 is about AI exercise variation. Three negation items cannot carry it. Generate a proper batch. |
| 5 | ERD claims an `is_ai_generated` column | **Manuscript** | Redraw the ERD to show provenance via `version` plus the `ai_generation_logs.exercise_id` link. Adding a column would be churn for nothing. |
| 6 | ERD claims AI_FEEDBACK stores "the prompt used" | **Manuscript** | Rename to `feedback_request_logs`, drop "the prompt used", add `prompt_version`, provider, model, outcome. Storing full prompts would bloat the table for no research value. |
| 7 | Exercise prompt output format described wrongly | **Manuscript** | One sentence: the JSON is `formula`, `variableAssignment`, `proposedCorrectValue`. |
| 8 | Fallback explanations called "reviewed" | **Middle ground** | Have the five experts rate the ten fallback explanations alongside the AI outputs — same rubric, same sitting, ten extra items. That makes them genuinely expert-reviewed *and* gives you an AI-versus-prewritten quality comparison, which strengthens Objective 3(c). Then flip `expertReviewed` in `reviewed-feedback.js`. |
| 9 | CLT section claims difficulty adapts to cognitive capacity | **Manuscript** | Say difficulty is reduced on repeated failure and never raised automatically, and that students select their own exercises. Adding a promotion path is an engine change this close to collection. |
| 10 | Adaptability Score not implemented | **Manuscript** | Replace it in 3.6.4 and 3.8.3 with the per-misconception episode metrics the system already exports. Those are a better finding: they show whether a specific misconception stopped recurring. |
| 11 | 35-word cap on AI feedback undocumented | **Manuscript** | Add one sentence. It is a design decision worth owning, and it bears on the rubric's Clarity criterion. |
| 12 | Pre/post use the same ten formulas | **Manuscript** | State it plainly: same ten structures, different variable assignments, which holds difficulty constant between occasions. |
| 13 | All twenty test items are Level 2 | **Manuscript** | Defensible as designed: mastery evidence only counts Level 2 and above, so testing at Level 2 is coherent. Say that instead of implying a spread across levels. |
| 14 | Two items per connective | **System (author decision 2026-11-23)** | Extended to 25 items per form, five per connective: the ten v1 items plus fifteen Level 3 items (`src/config/test-items-v2.js`, `docs/test-sets-v2.md`). Published as `pretest-v2` / `posttest-v2`; v1 retired. Needs the adviser's content review before the pre-test. |
| 15 | CTA percentage floor | **Done (system)** | Rescaled from the floor, committed as `5b22b19` and `b9f021f`. Manuscript 3.8.3 already matches. |
| 16 | CTA omits the biconditional | **Manuscript** | Scope the claim: the transfer task samples four of the five connectives. Changing the instrument means another expert review. |
| 17 | CTA instrument is `pending-expert-review` | **System / process** | Get the CVI review done, then republish with `reviewStatus: expert-approved`. Pilot-flagged data is not research data. |
| 18 | Paper says Bcrypt, dependency is `bcryptjs` | **Manuscript** | One word. |
| 19 | `.env.example` stale approval comment | **Done (system)** | Committed as `9bab83a`. |
| 20 | Legacy unused `cta_scores` table | **Neither** | Leave it. Just export from `cta_ratings`, not `cta_scores`. |

Count: eleven manuscript-only, four system, two middle ground, two already done, one no-op.

---

## For Claude Code

Short, because most of what remains is writing and process rather than code. Run these one at a time, reviewing between.

**CC-1 — Dry-run the template population.** From `backend/`, `node --env-file=.env scripts/populate-template-exercises.js`. Default is a read-only transaction. Report the per-cell plan: templates applicable, items available, duplicates skipped, templates excluded by C1. Do not pass `--write`.

**CC-2 — Write the template population,** after reviewing CC-1's plan and deciding whether to cap with `--per-cell N`. Then regenerate coverage with `scripts/remediation-supply-report.js` and diff it against `docs/remediation-supply-report.md`.

**CC-3 — Dry-run the AI exercise batch.** Inspect `scripts/populate-exercise-batch.js` and report what it would call, how many requests, and against which connectives and levels, *before* running anything. This one spends money and writes to the catalog.

**CC-4 — Place the consent document.** Save the completed `research-consent.json` to `backend/config/research-consent.json`, set `RESEARCH_CONSENT_FILE=config/research-consent.json` in `.env.example`, and change `RESEARCH_CONSENT_MODE` to `required` in `render.yaml`. Do not invent any content in the JSON.

**CC-5 — After the expert session only:** update `config/reviewed-feedback.js` to `expertReviewed: true` with a `reviewReference`, and bump `FALLBACK_VERSION`. Not before the review actually happens.

Standing constraints: never read or commit `backend/.env`; never write to the Render database without asking; follow the repo convention of recording authorization on policy changes and never invent an approval.

**Blocker:** Node is not installed on the working machine. CC-1 through CC-3 cannot run until it is. Install Node 20+ and run the full `node --test` suite across `backend/tests/` first, to confirm the baseline passes before changing data.

---

## For you and your adviser

1. Fill the eight placeholders in `research-consent.json`, confirm the retention period, and confirm you can honour deletion on request.
2. Book the five-expert session. It now covers four things in one sitting: the AI output rating (30 explanations, 30 exercises), the ten fallback explanations, content validity of the ten pre-test and ten post-test items, and the CTA instrument's CVI.
3. Fix the evaluation window dates, which the consent document and the auth rate-limit configuration both depend on.

## Manuscript edits still outstanding

The revised manuscript already covers sample size, the statistical treatment, the Objective 1 instrument, the TAM removal, ethics, and the CTA formula. Still to write, from the table above: items 5, 6, 7, 9, 10, 11, 12, 13, 14, 16 and 18. All are description changes, none needs new data, and the evidence for each is in the scan document.
