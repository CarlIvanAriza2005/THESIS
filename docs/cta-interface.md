# CTA interface and administration

## Ordered multiple choice (author decision 2026-11-25)

The Critical Thinking Transfer Tasks are now ordered multiple choice and are scored automatically. The author made this decision on 2026-11-25. The earlier open-response tasks, the researcher (rater) scoring screen and researcher accounts are no longer part of the study flow. Their data is kept and stays readable (see "Earlier open-response data" below).

| | |
| --- | --- |
| Instrument | `cta-ordered-choice-v2`, from `docs/cta-ordered-choice-v2.json` (saved exactly as supplied by the author) |
| Shape | 3 tasks × 4 questions = 12 questions; each question has exactly 4 options at rubric levels 1, 2, 3 and 4 |
| Criteria | each task asks one question per criterion: `logicalAccuracy`, `reasoningExplanation`, `connectiveApplication`, `transferToCodeContext` |
| Review status | `author-reviewed`: reviewed by the author on 2026-11-25. **The thesis adviser's review is pending.** No adviser approval, name or date is recorded. |
| Replaces | `cta-adviser-v1` and `cta-author-draft-v1` (open response), now retired |

### Content file

`backend/src/domain/cta/ordered-choice.js` (`validateOrderedChoice`) refuses a file unless every one of these holds:

- it has `id` and `rubricVersion`;
- it has exactly 3 tasks, with `taskType` 1, 2 and 3 in order, each with a title and a scenario;
- each task has 4 questions, one per criterion;
- each question has exactly 4 options at levels 1, 2, 3 and 4;
- question and option ids are unique;
- every question and option has text.

In tasks 2 and 3 the code sits inside the scenario after a blank line. The screen shows the text before it, the code as a monospace block, and any text after it.

`levelRationale`, `notes` and `reference` are documentation only. They are stored with the instrument (`content`, and `rubric_descriptors` holds each question's `levelRationale`) but are never sent to students. Option levels are not sent either. Students receive only:

- for each task: its title, the scenario text and the code;
- for each question: its id and prompt;
- for each option: its id and text.

### Publishing, versioning and review status

Migration 015 (`backend/database/migrations/015_cta_ordered_choice.sql`) makes these changes:

- `cta_instruments` gains `format` (`open-response` or `ordered-choice`), `content` and `retired_at`, and accepts the `author-reviewed` status;
- it adds the `cta_choice_attempts` and `cta_choice_answers` tables;
- earlier tables are not changed.

Instruments are versioned like the test sets. A new version gets a new id, an existing id is never overwritten, and publishing retires every other unretired instrument (`retired_at` set, `pilot_enabled` false).

```powershell
# from backend/: dry run first (READ ONLY transaction), then write
node --env-file=.env scripts/publish-cta-ordered-choice.js
node --env-file=.env scripts/publish-cta-ordered-choice.js --write
```

The publish script records the reference "Reviewed by the author on 2026-11-25; the thesis adviser's review is pending."

The status can be changed later without republishing, once a real review has taken place. `set-cta-review-status.js` runs a dry run unless `--write` is given:

```powershell
node --env-file=.env scripts/set-cta-review-status.js cta-ordered-choice-v2 <status> "<reference to the actual review>" [--write]
```

The tool records what it is given and cannot verify that a review happened. Each attempt stores the instrument's status at the time it was started, so a later change does not relabel earlier attempts.

Students are offered the newest instrument that meets all three conditions:

- it is ordered choice;
- it is not retired;
- its status is `adviser-approved`, `expert-approved` or `author-reviewed`.

If no instrument qualifies, students see "The tasks are not available yet."

**Applied on local `thesis_dev` (localhost) on 2026-11-25:** migration 015, then the publish script (dry run, then `--write`). `cta-ordered-choice-v2` is active as `author-reviewed`, and `cta-adviser-v1` and `cta-author-draft-v1` are retired. Nothing was written to Render. Production needs migrations 014 and 015, which run at startup, and gets the instrument through the content copy (`copy-content-to-production.js`, full rows including `retired_at`).

## Student screen

The student route is `/cta/:posttestId`, linked from the completed post-test results.

1. **Start.** A short introduction, then "Start the tasks". Starting creates the attempt and shuffles each question's options for this student. The order shown is stored (`option_orders`). Resuming shows the same order and continues at the first unanswered question.
2. **One question per screen.** The task's scenario and code block appear above each question, with "Question n of 12".
3. **Every question is required.** "Save and continue" stays disabled until an option is chosen.
4. **Answers lock when the student moves on.** Continuing saves the answer, which can no longer be changed. There is no back button, and the server enforces this too.
5. **Submit at the end.** After question 12, "Submit my answers" submits the attempt and the server scores it. No score, level or band is shown to the student.

Seconds per question: the browser measures active time while the question is on screen, paused while the tab is hidden. That time is sent with the answer. The server keeps values from 0 to 86,400 rounded to 0.1 s, and stores null for anything else. Truth rules are never shown on this screen. The labels around the task content live in `CTA_SCREEN` in `frontend/src/content/learning-content.js`.

## API

All routes are under `/api/v1/cta` and need a valid JWT. The active-test guard answers first: while a test is unfinished, every route returns 409 `TEST_ACTIVE`.

| Method and path | Behavior |
| --- | --- |
| GET `/student/:posttestId` | Returns one of four states: `not-started`, `in-progress` (attempt id, answered count, tasks, and questions in the stored option order), `submitted`, or `content-pending`. |
| POST `/attempts` | `{posttestSessionId}`. Starts the attempt, or resumes it if one exists, and returns 201 with the in-progress view. |
| POST `/attempts/:id/answers` | `{questionId, optionId, seconds?}`. Saves the answer to the current question and returns 201 with `{answered, total}`. |
| POST `/attempts/:id/submit` | Scores the attempt and marks it submitted. All 12 answers are required. |

Errors:

| Status | Code | When |
| --- | --- | --- |
| 400 | `INVALID_REQUEST` | Malformed ids or body, an unknown question, or an option that does not belong to the question |
| 404 | `NOT_FOUND` | Another student's or a missing post-test or attempt |
| 404 | `CONTENT_PENDING` | No offered instrument |
| 409 | `POSTTEST_REQUIRED` | The post-test is not submitted. **No CTA before the post-test.** |
| 409 | `ANSWER_LOCKED` | Changing an answered question |
| 409 | `OUT_OF_ORDER` | Skipping ahead |
| 409 | `CTA_INCOMPLETE` | Submitting with fewer than 12 answers |
| 409 | `CTA_SUBMITTED` | Anything after submission |

Each stored answer holds the option id, its level, and its displayed position. The level is looked up from the option id, never from the position on screen.

## Scoring

A criterion score is the level of the chosen option. The existing rubric code (`taskTotal`, `summarizeCTA` in `backend/src/domain/cta/rubric.js`) totals the 12 levels:

- raw total 12–48;
- CTA% = (raw − 12) / 36 × 100;
- bands: High Transfer at least 85%, Moderate at least 70%, Partial at least 55%, otherwise Minimal, classified on the unrounded value.

The bands are unchanged. Scoring happens on submit, and there is no rater step.

## Analysis and export

- **Export:** `backend/scripts/export-remediation-metrics.js` writes `cta_responses.csv`, one row per answered question of a submitted attempt, with these columns:
  - participant code and attempt code
  - instrument and its review status
  - task, question id and criterion
  - option id and its level
  - displayed position (1–4)
  - seconds

  There is no `cta_key.csv`, because each option's level is already in the row. The old rater export (`cta.csv`) is gone.
- **Chapter 4 (`backend/scripts/analyze-study.js`, report 4.7):**
  - the CTA% and bands come from `summarizeCTA`;
  - **Cronbach's alpha** is computed over the 12 items, from complete attempts;
  - the ICC is dropped, because there are no raters.
- **CTA effort screening:**
  - an answer under 5 s is a rapid guess (`CTA_RAPID_SECONDS`);
  - CTA RTE is the share of timed answers at 5 s or more;
  - a participant is flagged when CTA RTE < 0.90, or when they chose the same displayed position on all 12 questions.

  The CTA is reported for all participants and again without the CTA-flagged participants. Objective 5 (gain vs CTA) in the "without flagged" run also excludes them.
- All submitted attempts are analysed. The report counts them by instrument review status, so author-reviewed attempts are visible as such.

## Earlier open-response data

Nothing is deleted:

- Migration 007/008 tables (`researcher_accounts`, `cta_submissions`, `cta_responses`, `cta_ratings`) and their rows stay in the database and can be read with SQL.
- A student with an earlier open-response submission for a post-test is shown "submitted" and cannot start the new CTA for that post-test.
- `docs/cta-adviser-v1.json`, `docs/cta-author-draft-v1.json` and `docs/cta-live-verification.json` are kept as records.

Removed from the active flow:

- the researcher scoring page `/research/cta` and its frontend route;
- the `/research/*` CTA API routes and the open-response `POST /submissions`.

The legacy scripts `grant-researcher.js`, `publish-cta-instrument.js` and `setup-cta-pilot.js` were deleted on 2026-11-25. Nothing else used the researcher role: test-set publishing, the exports and the frontend never checked it. No researcher accounts are needed. Open-response instruments still in the database are never offered to students.

## Verification

Backend tests run real HTTP with signed JWTs against PGlite:

- `tests/unit/cta-ordered-choice.test.js`;
- `tests/integration/cta-ordered-choice.test.js`, which checks:
  - the shuffle is stored and reused on resume
  - scoring uses the option id, not the position
  - locked and out-of-order answers are refused
  - totals match `summarizeCTA`
  - no CTA before the post-test is submitted
  - option levels and documentation fields never reach the student
- `tests/integration/cta-review-status.test.js` covers `author-reviewed` and `setCTAReviewStatus`.

`frontend/tests/cta.spec.js` (mocked API) checks:

- one question per screen
- the scenario and the monospace code block
- options in the server's order
- answers sent by option id with seconds
- no back button
- submit, and no score shown
- that the scoring page is gone

The tests do not establish the instrument's validity. That needs the adviser's content review.

## Manual walkthrough (local)

1. Start the API on port 3000 (`npm start` in `backend/`) and the frontend (`npm run dev -- --port 5174` in `frontend/`).
2. Register a fresh student and sign in. Take the pre-test, then the post-test.
3. On the post-test results, choose "Continue to CTA tasks", then "Start the tasks".
4. Answer the 12 questions. Each is locked when you continue. Then submit.
5. Check the stored rows:

   ```sql
   SELECT raw_total, task_totals FROM cta_choice_attempts ORDER BY started_at DESC LIMIT 1;
   ```

   and `cta_choice_answers` for that attempt.
