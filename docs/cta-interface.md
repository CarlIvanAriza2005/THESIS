# CTA interface and administration

## Content is separate from the interface

No production CTA prompts, model answers, 1–4 scoring anchors, or approval have been invented or seeded. Under the adopted design (manuscript tracked changes, 2026-11-24) the thesis adviser does the content review; there is no CVI and no expert panel. The author must supply, and obtain the adviser's content review for:

1. A natural-language problem asking for a Boolean conditional expression.
2. A code fragment with a compound condition, its inputs, and instructions to determine its value and explain the reasoning.
3. Flawed conditional pseudocode, with instructions to identify and explain the logical error.

Include all needed code/inputs in each prompt. All three responses use text areas; Type 2 accepts a short textual answer and reasoning. These are preserved verbatim, not sent through the practice true/false parser. Research content should establish any language/syntax conventions. Reviewed 1–4 descriptors for all four criteria must also be supplied. Test fixtures are clearly marked and never published to the live database.

## Accounts and independent ratings

This implementation uses server-enforced researcher authorization, not an unlinked page as its security boundary. Existing JWT authentication identifies the account. Public registration grants no researcher access. `researcher_accounts` is checked on every scoring API call, so revocation does not require waiting for JWT expiry. A researcher is an explicitly privileged existing account; the legacy `students` table remains the account identity store. Raters cannot score their own submissions. Researchers can access the study-wide queue; per-study rater assignment is not implemented.

Multiple independent raters are supported (recommended default, awaiting the user's preference). Each response/rater pair can be recorded once. The UI exposes only that rater's scores, without other raters' ratings. Each rater receives a separate 48-point summary; there is no averaging, adjudication, or invented consensus policy. Ratings and student submissions are final; amendments need a deliberately designed audit workflow.

## Database and setup

Migration 007 adds researcher_accounts, cta_instruments, cta_submissions, cta_responses and cta_ratings. It leaves the original legacy cta_scores table unchanged; new interface ratings live in cta_ratings, linked to actual response and authenticated rater IDs. Response text, task type, instrument/rubric version, posttest link, submission time, score evidence and rating time are retained. Join cta_ratings → cta_responses → cta_submissions → cta_instruments to export raw, unaveraged criterion scores for reliability analysis. No reliability coefficient is computed by this interface.

Migrations 007 and 008 are applied to the live database and the API has been restarted. Migration 008 records review status, explicit pilot availability, and the instrument review status at submission time. test@example.test has researcher access. Pending content is unavailable unless explicitly pilot-enabled; the supplied draft is enabled for functional testing, not CVI-approved research.

To grant a researcher role to an existing account (administrator only):

```powershell
node --env-file=.env scripts/grant-researcher.js EXISTING-ACCOUNT-UUID
```

To publish an authored, reviewed instrument:

```powershell
node --env-file=.env scripts/publish-cta-instrument.js path/to/reviewed-instrument.json
```

Required instrument JSON fields:

- `id`: immutable version identifier.
- `tasks`: exactly three ordered `{taskType: 1|2|3, prompt: string}` entries.
- `rubricVersion`: reviewed rubric identifier.
- `rubricDescriptors`: logicalAccuracy, reasoningExplanation, connectiveApplication, transferToCodeContext; each an ordered array of four nonempty descriptors for scores 1 through 4.
- `reviewStatus`: must be `adviser-approved` (the adopted design: the thesis adviser reviews the tasks) or `expert-approved` (kept valid for compatibility) for the research publication CLI. Both are treated identically for research use, and the status is stored on the instrument and on every submission. Pending content (`pending-expert-review`) uses the explicit pilot setup; students see the neutral notice "Pilot task content: pending review" and its submissions are pilot data.
- `reviewReference`: reference to the actual review evidence (the adviser's content review). The tool records this reference; it cannot verify that the human review actually occurred. The `adviser-approved` status (migration 013) records an adviser review truthfully; no instrument is relabelled by the migration.

Publish new versions under new IDs. Existing versions cannot be overwritten by the tool. Instrument contents must remain immutable after use. If multiple instruments are published the UI allows selection: administrators must tell participants which instrument to use; per-student instrument assignment is not implemented.

## API and sequence

All routes below use `/api/v1/cta` and require a valid JWT. Student ownership and completed `posttest` kind are verified on the backend, not merely via frontend routing. An active test blocks CTA through the existing API guard; submission rechecks active tests under the same student-row lock. No CTA result modifies practice mastery, difficulty, diagnostic accuracy or AI logs.

| Method/path | Behavior |
|---|---|
| GET /student/:posttestSessionId | Own completed posttest required; returns published instrument prompts, content-pending, or submitted acknowledgement. No rater scores/descriptors exposed. |
| POST /submissions | `{posttestSessionId,instrumentId,responses:[{taskType:1,text}, {taskType:2,text}, {taskType:3,text}]}`; atomic full submission, 201 acknowledgement. One CTA submission per posttest session. |
| GET /research/submissions | Researcher-only submitted-response queue. |
| GET /research/submissions/:id | Researcher-only prompts, responses, rubric descriptors, own ratings and own aggregate. |
| POST /research/responses/:id/ratings | Researcher-only `{scores:{logicalAccuracy,reasoningExplanation,connectiveApplication,transferToCodeContext},evidence}`; rater identity comes only from verified JWT. Returns task total /16. |

Missing or malformed ratings/text return 400, wrong role 403, inaccessible student posttest 404, unfinished/non-posttest session or repeated submission/rating 409. Empty responses are rejected rather than silently assigned zero. Student response maximum is 20,000 characters per task; rating evidence maximum is 10,000. Free text is displayed as escaped React text, never HTML or executable code.

Student route: `/cta/:posttestId`, linked only from completed posttest results. Researcher route: `/research/cta`, intentionally absent from student navigation. Unsubmitted responses are component-local and lost on refresh/navigation; no draft persistence or automatic submission is implied. Submission timestamps denote server receipt, not time spent on tasks.

## Rubric and calculation

Logical Accuracy, Reasoning Explanation, Connective Application and Transfer to Code Context each receive an integer human score 1–4. Sum gives /16 per task; exactly one rating for each of the three task types from the same rater gives /48. Incomplete assessments return null total/percentage/classification, not zero-filled aggregates.

Percentage = (total − 12) / 36 × 100, scaled from the rubric floor (12 = 0%) to the maximum (48 = 100%); `ctaPercentage` and `ctaBand` in `backend/src/domain/cta/rubric.js`. Classify using the unrounded value: at least 85% High Transfer, at least 70% Moderate, at least 55% Partial, otherwise Minimal. For complete integer-scored assessments this means totals 43–48, 38–42, 32–37, 12–31. No attainable total lies in the fractional gaps between the thesis's displayed integer bands. Display rounding to two decimals does not change classification. The app shows each rater's own result and never averages. The Chapter 4 analysis (`backend/scripts/analyze-study.js`) takes as the final score the mean of the two primary raters' totals, or the third rater's total where a third rater scored the submission, and classifies that value unrounded (a mean of 31.5 is 54.17%, Minimal). Incomplete instruments get no final score.

## Verification

Backend tests use actual HTTP, verified JWTs, and isolated SQL storage. They verify ownership, completion, student role denial, revocation, independent rater records, invalid score rejection, duplicate prevention, exact response preservation and no AI/practice writes. Unit tests enumerate every possible complete integer total. Browser tests use fixture API responses to check student submission, researcher scoring, access-denied and pending-content states. They do not certify task validity, CVI, inter-rater reliability, or instrument equivalence.

## Current live pilot and manual walkthrough

Research instrument (2026-11-24): `cta-adviser-v1` (`docs/cta-adviser-v1.json`), the same tasks and descriptors as the draft, `adviser-approved` after the thesis adviser's content review on 2026-11-24, as reported by the author. Published on local `thesis_dev`; the draft below is no longer offered (`pilot_enabled=false`), so students see only `cta-adviser-v1` and no pilot notice.

Draft instrument: cta-author-draft-v1. Review: pending-expert-review (pilot; not offered since 2026-11-24). All three prompts and 16 score descriptors are preserved in docs/cta-author-draft-v1.json. Student and researcher screens identify pilot content. Submissions snapshot review status; later approval does not relabel old pilot submissions. Synthetic verification records are labeled FUNCTIONAL TEST ONLY and must be excluded from research analysis. The posttest session used in that check is recorded in docs/cta-live-verification.json.

1. Open the running frontend at http://127.0.0.1:5174/register. If starting it yourself, run `npm run dev -- --port 5174` from frontend; the API runs with `npm start` from backend on port 3000.
2. Register a fresh student email and password; sign in on /login. Use a different account from test@example.test because self-rating is blocked.
3. Open /tests and start posttest-v1. The current implementation does not require completing a pretest first. Answer all final and intermediate fields and finish the full test. No correctness requirement gates CTA; completion is required.
4. On posttest results, click Continue to CTA tasks. Confirm the pending-review pilot notice, then enter full responses to all three supplied tasks and submit. Submission is final.
5. Visit /app and sign out. Log in with test@example.test and your existing password. No password was changed by setup.
6. Navigate directly to /research/cta; this route is intentionally not linked in student navigation.
7. Select your submission. The queue lists submission IDs and instrument IDs in submission order, oldest first; your newly submitted record is normally last. Avoid the earlier synthetic FUNCTIONAL TEST ONLY response set.
8. Read each prompt and response, consult all four visible 1?4 reference lists, select a score for every criterion, add rating evidence and click Record rating for each task. Ratings are final and cannot be overwritten.
9. After all three ratings, verify the overall /48 total, percentage, and transfer classification. An incomplete set shows a pending overall score. Each independent rater has a separate result.

The backend serves reviewed/pilot instrument content via authenticated HTTP; the browser does not read these local JSON files. Live verification used normal locally signed JWTs for the researcher account, without accessing/resetting its password. Browser tests verify all 16 authored descriptors visibly rendered alongside the controls. No external AI calls are involved.
