# Fixed Pre-Test / Post-Test mode

## Separation from practice

The existing assessment.service.js couples practice submission to difficulty classification, mastery evaluation, and remediation inside attempts.save. It is deliberately not called by test mode and has not been edited. Test mode reuses parseFormula, evaluateFormula and assessResponse (pure deterministic diagnostics) through a new test-assessment service. No AI provider is injected into that service.

Migration 005 creates test_sets, test_sessions and test_responses. Nothing is inserted into practice attempts, violation_records, progress or feedback logs. Test diagnostics, including isCorrect, correctValue, rule version and violation evidence, are stored in test_responses; join its session to obtain student ownership and the explicit pretest/posttest kind. Practice's five-attempt windows cannot see these rows.

Shared wiring changes: createRepositories exposes testRepository; app.js registers authenticated test routes and blocks practice/progress/feedback API requests while the same student has an unfinished test. Practice's internal scoring and repositories are otherwise unchanged. Practice transactions and test starts now acquire the same student-row lock before any progress locks. Practice rechecks for an active test inside that transaction; it either commits completely before test activation or rejects with 409 and rolls back. Delayed AI feedback is suppressed server-side if a test started during generation (including a test already completed). Final feedback validation and synchronous HTTP serialization hold the same student lock. Previously delivered or already network-buffered content cannot be recalled; this is not a proctoring system. Reusing exercises previously seen in practice is an instrument-design decision, not prevented by this feature.

## Practice opens after the pre-test

Nothing taught in practice can reach the pre-test: until the student has submitted a pre-test, the server refuses every practice, feedback and AI endpoint with 409 `PRETEST_REQUIRED` ("Practice opens after the pre-test."), reading and writing nothing and calling no AI provider. The guard is `PRACTICE_PATHS` in `backend/src/app.js` (prefix match, checked with `testRepository.pretestSubmitted`, the same check as the post-test lock):

- `/exercises`: the practice list and exercise detail, and practice submissions (`POST /exercises/:id/attempts`);
- `/attempts`: diagnostics, AI explanations and their ratings, about-formula notes, suggested practice;
- `/study-plan`: the Study Plan (targeted practice);
- `/progress/history`: the learning history, which replays stored explanations.

Consent, profile, the dashboard, the progress summary (`GET /progress`), tests and CTA stay reachable, and unknown routes still answer 404. While a test is unfinished the active-test guard answers first (409 `TEST_ACTIVE`). Attempts recorded before the lock existed are locked the same way. Any new endpoint that teaches truth rules (the glossary's meanings, lesson cards) must sit under one of these paths or be added to the list; the practice-only lesson cards (backend/src/content/lesson-cards.js) are served by GET /exercises/lessons for this reason. The rules glossary is currently bundled with the practice exercise page and renders only after that page's exercise has loaded, which the lock prevents.

The dashboard's next step is "Take the pre-test" until it is submitted, and its response carries `practiceOpen`; the dashboard, the Learn page (`/exercises`), the exercise page and the Study Plan page show "Practice opens after the pre-test." from `frontend/src/content/learning-content.js` (pending adviser review; `docs/learning-content-review.md`). Tests: `backend/tests/integration/practice-pretest-lock.test.js` (every locked endpoint before and after a real pre-test submission, the reachable endpoints, no writes or AI calls) and `frontend/tests/practice-lock.spec.js` (mocked). Existing integration fixtures whose students practise now record a submitted pre-test first (`backend/tests/fixtures/pretest.js`: a retired fixture set with an unparseable item, so it changes nothing else); the export fixture now takes its pre-test before practice.

## Operational rules and methodological decisions

- Full ordered submission is simpler than buffering/scoring individual requests: one transaction evaluates all items, inserts all diagnostics, then marks the session complete. Until then the results route returns 409. Concurrent submission to a session is serialized by a row lock; resubmission is rejected with 409.
- All final and intermediate answers must be supplied as the strings "true" or "false". Missing/null/malformed answers cause 400 and no test writes; no guessed missing-answer scoring policy is introduced. Items without intermediate operations use an empty intermediateValues array.
- The score is X/N correct final answers, one point per item, no partial credit. Intermediate responses support stored diagnosis only. This does not infer mastery status or alter CTA scores.
- One session per student/set version, one unfinished test per student. Starting the same set resumes the existing session or returns its completed status. These conservative administration defaults prevent accidental retakes; different retake rules need an explicit decision. A post-test can be started only after the same student has submitted a pre-test (409 `PRETEST_REQUIRED` otherwise), and `GET /tests/sets` hides post-test sets until then, returning `posttestLocked: true` so the page can say why. When practice ends and the post-test begins is the facilitator's decision; the system sets no minimum practice. No test time limit or cancellation/reset API is invented. Authentication expiry is not a test time limit.
- Question sets and sessions contain snapshots of the exact ordered formulas, variable assignments, versions and exercise IDs. The creation tool never overwrites an existing set ID; publish a new version instead. Items are not adaptively selected.
- Actual pre/post lists and equivalence/coverage must be chosen by the thesis author/adviser. This implementation does not certify a research instrument. No live test sets are automatically seeded.

## Configure a fixed set

Run `npm run migrate` from backend to install migration 005 before restarting the updated server. Create a JSON file with your approved ordered IDs:

```json
{
  "id": "pretest-v1",
  "kind": "pretest",
  "exerciseIds": ["FIRST-EXISTING-EXERCISE-UUID", "SECOND-EXISTING-EXERCISE-UUID"]
}
```

Those strings are placeholders, not usable IDs. Run `node --env-file=.env scripts/create-test-set.js path/to/your-set.json`. Repeat with your posttest ID and kind. The script validates referenced formula/assignment structures and writes their snapshots in a transaction. It makes no AI calls. This is an administrative CLI, not an unauthenticated public authoring endpoint.

## Authenticated API

All routes below are under /api/v1 and use the existing JWT student identity.

| Method and route | Request / result |
| --- | --- |
| GET /tests/sets | `{testSets:[{id,kind,count}]}`; no question answers |
| GET /tests/active | `{sessionId: UUID or null}` for current owner |
| POST /tests/sessions | `{testSetId:"pretest-v1"}` → 200 `{sessionId,testSetId,kind,status,exercises}`; idempotent start/resume |
| GET /tests/sessions/:id | Same owner-only student-safe session view |
| POST /tests/sessions/:id/submit | Complete ordered answers → `{sessionId,status:"submitted",resultsUrl}`; no per-question feedback |
| GET /tests/sessions/:id/results | 409 before completion; after completion `{sessionId,testSetId,kind,status:"submitted",correct,total,submittedAt}` |

Each student-visible exercise has exactly exerciseId, formula, variableAssignment and intermediateSteps (`{operationPath,formula}`). No answer keys, correct values, prior attempts, violations, difficulty recommendations or mastery data are serialized. Unknown/other-owner sessions return 404. Submit accepts only:

```json
{
  "answers": [
    {
      "exerciseId": "EXERCISE-UUID-FROM-SESSION",
      "response": {
        "finalValue": "false",
        "intermediateValues": [{"operationPath":"/right","value":"false"}]
      }
    }
  ]
}
```

The array must contain every session exercise in its returned order, and every returned intermediate step in order. Extra, duplicated, reordered or missing items are rejected. Submission is final; a network retry after commit returns TEST_SUBMITTED, and the frontend offers a results link to resolve that uncertainty.

## Frontend

The Tests link opens /tests. Its distinct test layout includes the no-feedback notice, session timer, fixed formulas and answer controls. All questions are shown together, matching the bulk submission model. No glossary, explanation panel, correctness meter or adaptive next-step guidance is displayed. Results have their own /tests/sessions/:sessionId/results route and rely on server completion checks, not just a hidden client button.

Unsubmitted answers are component-local and are lost on full reload/sign-out; the unfinished server session can be resumed with the same question snapshot. No answers are sent while choosing options. After completion only the final score is shown, not a teaching explanation or answer key.

## Verification

HTTP tests run actual SQL in isolated embedded PostgreSQL and use verified JWTs. They compare complete practice attempts/progress/feedback-log snapshots before and after pre/post submissions, assert zero instrumented provider calls (including a blocked practice explanation request), check correct stored violations, delayed results, ownership, order/completeness validation, and duplicate submission. Frontend browser tests intercept network requests and assert one bulk submission and no practice/AI calls. The paid live-model integration test remains opt-in and is skipped in normal regression runs.

## Concurrency verification

`tests/integration/test-mode-concurrency.test.js` uses real PostgreSQL connections in a disposable random schema. It forces both practice/test orderings using gates, observes a real PostgreSQL row-lock wait, checks uncommitted writes remain invisible, and compares attempts, violations and progress snapshots. Two delayed mock-provider cases verify HTTP 409 with no teaching content after an intervening active or completed test. No external AI calls occur; mock calls already started are not canceled and audit logs can still complete.

Run from backend in PowerShell:

```powershell
$env:RUN_PG_RACE_TESTS='1'
node --env-file=.env --test tests/integration/test-mode-concurrency.test.js
Remove-Item Env:RUN_PG_RACE_TESTS
```

The database account needs permission to create/drop the isolated test schema. Normal `npm test` skips this PostgreSQL-specific test unless enabled. The checks exercise controlled overlaps, not an exhaustive load benchmark. The delivery boundary is backend response serialization, not browser receipt: bytes sent before a test starts may arrive later. The session-count generation marker assumes sessions are retained (there is no application deletion endpoint). All practice writes must continue through this repository, and all test creation must honor the student lock.

## Reserved pre/post items

Migration 006 adds reserved_test_items keyed by canonical parsed formula and JSONB truth assignment. This excludes equivalent notation and duplicate exercise IDs, including future duplicates, from practice catalog selection and direct exercise lookup. Practice saves recheck reservations inside the transaction under a table SHARE lock; the publication transaction takes EXCLUSIVE before inserting reservations. Exclusion is permanent, independent of active/completed test sessions. Test sessions use their own snapshots and remain accessible.

The approved pretest-v1/posttest-v1 sets are published. See published-test-sets.json for ordered UUIDs, formulas, and assignments. Publication created six approved assignment variants and 20 reservation combinations atomically. No existing exercise was edited. The reservation integration test verifies catalog omission, direct GET/POST 404, equivalent-notation duplicate blocking, stale repository-write rejection, unchanged progress, and test access. Existing historic exposure or already-delivered content cannot be undone.

## One question per screen and per-question timing (2026-11-25)

The test screen (`frontend/src/components/TestRunner.jsx`) shows one question at a time: "Question 5 of 15" (the count is the test's own), Back/Next, the safe symbol-name component (each symbol's name as a tooltip, listed under the formula; the notation guide with symbols and readings only), the neutral test step note, and "Your answers are saved automatically in this browser" (the existing `test-answer-store.js`). After the last question, a review screen lists every question as answered or not; submission is possible only when every question is answered (the API refuses incomplete tests, as before). Pre-test and post-test screens are identical.

Per-question timing is recorded in the browser and sent with the submission as an optional `timing` field: `[{ position (0-based), activeMs, firstAnswerMs, answerChanges }]`.

- `activeMs`: time the question was on screen while the tab was visible (paused while the tab is hidden or another question or the review screen is showing).
- `firstAnswerMs`: active time on the question until its first answer (null if its answers were restored from an earlier visit).
- `answerChanges`: changes to an answer already given on that question.

It is stored in `test_response_timings` (migration 014, `timing_version` `test-timing-v1`) inside the submission transaction, under a savepoint. Timing never affects scoring, validation or the response: entries are sanitized (`backend/src/domain/test-timing.js`) and malformed ones dropped, never rejected; a missing `timing` field (older clients) is fine; if timing cannot be stored (for example, a database without migration 014), the submission still succeeds unchanged. Students never see timing. Migration 014 is applied on local `thesis_dev`; run the migrations on Render before deploying.

Tests: `backend/tests/unit/test-timing.test.js` (sanitizing), `backend/tests/integration/test-timing.test.js` (migration; submit with, without and with malformed timing; same response and score; stored rows; incomplete submissions still refused; submission succeeds when timing cannot be stored), `frontend/tests/test-runner.spec.js` (mocked: one question per screen, Back/Next, symbol names, review screen with unanswered questions, saved answers after reload, timing payload with the hidden-tab pause, no timing shown).
