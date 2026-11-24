# AI Output Quality rating (pre-deployment round)

Implements the manuscript's AI Output Quality Rubric. In the adopted design (manuscript tracked changes, 2026-11-24) the **thesis adviser** rates 30 AI-generated feedback explanations and 30 AI-generated exercises on Clarity, Accuracy, Relevance and Variety (1-5). The three IT experts answer only the ISO/IEC 25010 expert questionnaire and do not rate AI outputs. Every criterion and the overall AI Output Quality Score (AOQS) must reach a mean of 4.00, and means are interpreted with Table 3-9. With a single rater there is no inter-rater agreement statistic; Fleiss' kappa is computed only if two or more raters take part (`--expected-raters N`). As decided in `backend/decisions-and-tasks.md` (finding 8), the ten fallback explanations are rated in the same sitting with the same rubric, blinded among the AI explanations, and reported beside the AOQS for comparison, never inside it.

**Status:** tooling only. No packet has been generated (that needs the AI batch and the new OpenAI key) and no rating has taken place.

## What is rated

| Part | Items | How chosen |
| --- | --- | --- |
| AI explanations | 30 | 3 per misconception (10 rule violations). Each is a practice-template exercise where the student answers one step wrongly and every other step correctly, confirmed by the diagnostic engine to produce exactly that violation. Cases spread across templates, Levels 1-3, and final versus intermediate steps. C1-excluded templates are never used. |
| Fallback explanations | 10 | One per misconception (`reviewed-feedback.js`), each shown in the context of one case of its misconception. Shuffled with the AI explanations; the source is recorded only in `key.json`. |
| AI exercises | 30 | 6 per connective, `ai-rule-validated-v2` rows with a passed generation log, reserved test items excluded, spread over the levels available. For Variety, each item lists the existing non-AI bank items of the same connective and level. |

Explanations are rated on Clarity, Accuracy and Relevance; exercises on all four. The explanation descriptors quote the manuscript. **The exercise wording of Clarity, Accuracy and Relevance is a draft adaptation and must be confirmed by the adviser before the session** (`EXERCISE_WORDING_STATUS` in `backend/src/analysis/rating-rubric.js`).

Explanations are generated exactly as deployed: `gpt-5-mini`, `feedback-prompt-v4` (`FEEDBACK_PROMPT_VERSION=v4` in `render.yaml`), through the same feedback-service validation students get. A failure is never replaced by a fallback; the case is retried once, and if it still fails nothing is written.

## Steps

From `backend/`:

1. `node --env-file=.env scripts/build-rating-sample.js --plan --sample-id <ID>`: no OpenAI calls, no writes. Shows the 30 cases, the AI exercise supply per connective, and the calls `--write` would make (normally 30 requests, at most 120).
2. `node --env-file=.env scripts/build-rating-sample.js --write --sample-id <ID>`: paid. Writes `docs/rating-sample/<ID>/rater-packet.md`, `rating-sheet.csv` and `key.json`. Refuses on an exercise shortfall, a missing key, or an existing folder. The same `--sample-id` (or `--seed`) rebuilds the same selection.
3. Give the adviser `rater-packet.md` and a copy of `rating-sheet.csv` (rater code R1). **Do not give out `key.json`.**
4. `node scripts/score-rating-sample.js --sample ../docs/rating-sample/<ID> R1.csv [--write]`: no database, no network. Refuses incomplete or invalid sheets and lists every problem. Expects one rater by default; pass `--expected-raters N` and one sheet per rater if more take part. `--write` saves `results.md` and `results.json` beside the packet.

## Scoring rules

- Means are reported to two decimals and interpreted with Table 3-9. The 4.00 check uses the exact mean, so 3.999 does not pass even though it would display as 4.00 (the report shows three decimals in that case).
- The AOQS is the mean of every rating of every AI output on every applicable criterion. The verdict is ACCEPTED only when each criterion (AI outputs) and the AOQS reach 4.00; otherwise the manuscript requires revising the prompt template and rating a newly generated sample.
- With one rater (the adopted design) the report states that agreement does not apply. With two or more, Fleiss' kappa treats each item-criterion pair as a subject rated by every rater, per criterion and overall. It is undefined when every rating falls in one category, and it can be low when nearly all ratings are 4 or 5 even if raters broadly agree, so the report includes the rating distribution.

Tests: `tests/unit/rating-rubric.test.js` (including the Fleiss 1971 worked example, kappa 0.210), `tests/unit/rating-sample.test.js`, `tests/unit/score-ratings.test.js` (fake ratings only), `tests/integration/rating-sample.test.js`.
