# Data and API Contracts — First Draft

Status: JWT/bcrypt authentication, PostgreSQL repositories, persistent POST submission, and owner-scoped GET diagnostics are implemented. Live migration is pending DATABASE_URL configuration; migrations are tested against an isolated embedded PostgreSQL test instance. Deterministic mastery/remediation state is integrated; assessment makes no AI calls.

### Current authenticated persistence milestone

Production POST now returns the Section 3 **201 acknowledgement**, including `diagnosticUrl` and `submittedAt`, and sets Location to the diagnostic URL. GET returns the Section 4 diagnostic-results body, scoped by the authenticated student's ID. Attempt and violation writes are atomic. The former 200 diagnostic-only POST survives only in an explicitly enabled, isolated test harness; production startup always supplies repositories.

The same `authenticate(req, res, next)` interface now verifies bearer JWTs and supplies `req.auth.studentId`. No request body or test identity injector establishes production identity. Other students' attempts and nonexistent attempts both return 404. HTTPS remains a deployment responsibility.

`response.finalValue` and each `intermediateValues[].value` remain strings `"true"`/`"false"` or null, exactly as originally documented; JSON booleans remain invalid. Null intermediate values are missing evidence, not violations. Unsupported dependent diagnoses are omitted, while independent supported violations remain reportable. Top-level `responseStatus` describes the final response only. Null final answers yield null correctness and no violations.

### Authentication contracts (engineering choices)

- POST `/api/v1/auth/register`: `{ "email": "student@example.test", "password": "your-password" }`; 201 `{ "studentId": "UUID" }`. Exactly these two fields; normalized lowercase email; duplicate account 409.
- POST `/api/v1/auth/login`: same request fields; 200 `{ "accessToken": "JWT", "tokenType": "Bearer" }`; invalid credentials 401.
- Bcrypt cost 12, password minimum 12 characters and maximum 72 UTF-8 bytes. JWT HS256, issuer `logic-remediation`, audience `logic-students`, UUID subject, no expiry claim (author decision 2026-11-26; earlier tokens with `exp` are still refused after it passes). These are explicit security implementation choices, not source-derived assessment thresholds.
- Credential hashing and account creation precede token issuance via login. Tokens and hashes are not assessment response fields. Account recovery, email verification and refresh tokens are outside this milestone.
- Migration 002 adds nullable paired `email` and `password_hash` columns to existing students; old credentialless students cannot log in until provisioned. New registrations populate both. A `schema_migrations` table records migration checksums.

## 1. Authority and proposed engineering choices

Source: [Assessment and Mastery Rules](assessment-and-mastery-rules.md), especially Sections 2, 3, 6, 7.1–7.2, and 8. The latest user instruction authorizes the ten Section 3 identifiers as this draft's vocabulary. Their earlier “proposed” designation is not permission to invent additional diagnoses. The CTA framework reference is in Section 7.1; its actual scoring definition is in Section 7.2.

**Every route, field name, JSON representation, SQL identifier/type, key, status label, nullability choice, and HTTP status below is a proposed engineering choice [P], not wording or a data type specified by the thesis.** Confirmed subject matter is marked [C] in the provenance table. Example IDs, versions, formulae, and evidence are illustrative, not seeded records or approved instruments.

| Concept and provenance | Proposed names / representation [P] | Reason or limitation |
| --- | --- | --- |
| Student identity [C] | `studentId`; SQL `students.id UUID` | Minimal identity plus the explicitly documented credential extension in migration 002 |
| Exercise and version [C, §8] | `exerciseId`, `version`, `formula`; UUID/text | Each exercise row is an immutable revision; its ID pins attempts to content |
| Assigned values and correct evaluation [C, §2] | `variableAssignment` object of booleans; SQL JSONB; `correctValue` boolean | This draft covers one assigned valuation per exercise; full truth-table batch submission is not specified |
| Student response [C] | `response.finalValue` string or null; `intermediateValues` array; SQL JSONB | Retain response text so unparseable answers are representable |
| Correctness and response issues [C, §2] | `responseStatus` text enum; `isCorrect` boolean or null | Null means not evaluated, not an incorrect answer |
| Violations and supporting evidence [C, §§2–3] | `violationIdentifier` enum; `evidence` JSONB | Exactly ten allowed identifiers; structured evidence shape below |
| Applied rule version [C, §8] | `ruleVersion` text | Opaque version, no rule behavior encoded by the label |
| Attempt history/order [C, §8] | `submittedAt` UTC timestamp; internal `assessment_sequence` | Sequence orders the scored mastery window and same-exercise retry lookup |
| AI artifact and validation outcome [C, §8] | `kind`, `payload`, `validationStatus`, `validationEvidence` | Proposed log state machine; candidates are never assignable exercise rows |
| Prompt version [P, generation traceability] | `promptVersion` text | Technical audit metadata, not a thesis assessment criterion |
| CTA criteria, scale and totals [C, §7] | Four integer fields (SQL SMALLINT), calculated `taskTotal` | Each score 1–4; maximum 16 per task and 48 for three task types |
| Rubric version, evidence, assessor [C, §8] | `rubricVersion`, `evidence`, `assessorReference` text | Assessor resolved server-side; no staff table invented |
| CTA grouping/task identity [P, needed to associate the three tasks] | `assessmentReference`, `taskReference` text | Opaque references to the supplied instrument, not invented task names or pre/post classification |
| Record IDs and timestamps [P] | UUID; TIMESTAMPTZ | Application supplies IDs; database supplies timestamps |

Database proposal: PostgreSQL, using JSONB for structured responses and evidence. This is not a confirmed stack decision. The initial migration (live application pending configuration) is [001_initial_assessment_contracts.sql](../backend/database/migrations/001_initial_assessment_contracts.sql). Backend modules now use ES modules, configured in `backend/package.json`, with Node's built-in unit test runner.

Migration 003 adds explicit exercise target connectives, optional stored difficulty, per-student/connective progress, attempt classification snapshots, and ordered mastery evidence. Assistance eligibility remains outside this milestone.

## 2. Common transport conventions [P]

- JSON over authenticated HTTPS. Student submission/diagnostic access is limited to the authenticated student's records. CTA recording requires authorized assessor access; role names and identity infrastructure remain outside this schema.
- Clients never supply authoritative correctness, violations, rule versions, assessor identity, or AI validation outcomes. Reject these and other unknown request fields rather than accepting mass assignment.
- IDs are UUID strings; timestamps are ISO 8601 UTC strings. Version and instrument references are nonempty opaque strings.
- Request-shape failures return 400; unauthenticated requests 401; unauthorized assessor operations 403; missing or inaccessible student records 404; duplicate CTA task records 409. Failed business validation must not masquerade as an infrastructure failure.
- Example error shape: `{ "error": { "code": "INVALID_REQUEST", "message": "Request does not match the contract." } }`. Error names are proposed, not diagnostic violation identifiers.
- Database faults roll back related writes. Attempt, violations, and progress updates commit atomically. Every accepted scored submission counts; duplicate requests are not deduplicated. Retry means the latest scored attempt by this student on this same exercise was incorrect.

## 3. Submit a student response

**POST `/api/v1/exercises/{exerciseId}/attempts`**

Request (illustrative single-connective exercise `p ∧ q`, assignment `p=true, q=false`):

```json
{
  "response": {
    "finalValue": "true",
    "intermediateValues": []
  }
}
```

`response` and both its keys are required. `finalValue` is a string or null. The proposed lexical format accepts `true`/`false`, ignoring surrounding whitespace and letter case; other nonempty strings are retained as unparseable. Null or blank is missing. An intermediate entry is `{ "operationPath": "/left", "value": "false" }`, with string-or-null `value`. Empty intermediate arrays are valid and must not imply that intermediate reasoning was supplied.

`operationPath` [P] identifies a parsed formula node: `/` is root; `/operand` is a negation child; `/left` and `/right` are binary children, recursively composed. Paths must refer to existing operation nodes and be unique within the response; duplicate/nonexistent paths fail request validation. The domain AST evaluator provides this mapping; `domain/logic/formula-parser.js` now converts formula text to that AST. Root `/` is occupied by `finalValue` and cannot also be supplied in `intermediateValues`.

**Formula text versus student response text:** Stored exercise `formula` fields (and candidate formula text before validation) use the formula parser's grammar: `¬`/`!`, `∧`/`&`, `∨`/`|`, `→`/`->`, `↔`/`<->`, and parentheses. Precedence is negation > conjunction > disjunction > implication > biconditional. Implication groups right; other binary connectives group left. Variables are case-sensitive ASCII identifiers beginning with a letter. Student answers use the truth-value response grammar above, not formula text. No formula-submission task is defined. The submission service now parses formula text from an injected exercise reader; database-backed question-bank access remains deferred.

The server gets the student from authentication and loads the immutable exercise, its assignment and version. Client-provided variable assignments cannot alter the assessment.

201 response:

```json
{
  "attemptId": "30000000-0000-4000-8000-000000000001",
  "exerciseId": "20000000-0000-4000-8000-000000000001",
  "exerciseVersion": "exercise-v1",
  "responseStatus": "evaluated",
  "isCorrect": false,
  "hasStepErrors": true,
  "diagnosticUrl": "/api/v1/attempts/30000000-0000-4000-8000-000000000001/diagnostics",
  "submittedAt": "2026-09-19T08:00:00Z",
  "targetConnective": "conjunction",
  "difficultyLevel": 2,
  "currentDifficulty": 2,
  "consecutiveFailures": 1,
  "mastery": {
    "status": "not-mastered",
    "mastered": false,
    "sufficientEvidence": false,
    "scoredCount": 1,
    "correctCount": 0,
    "accuracy": 0
  },
  "remediation": {
    "targetConnective": "conjunction",
    "difficulty": 2,
    "generateExplanation": true,
    "practiceCount": {
      "min": 2,
      "max": 3
    },
    "action": "assign-practice"
  }
}
```

`responseStatus` is `evaluated`, `missing`, or `unparseable`. For missing/unparseable final responses, `isCorrect` is null. These are recorded response issues, not automatically wrong scored attempts or violations. Unscored responses do not enter the mastery window or change consecutive failures. Malformed JSON or wrong field types are 400 and do not create attempts. Evaluation and supported violation writes commit together; AI feedback is not a dependency of this transaction.

## 4. Retrieve diagnostic results

**GET `/api/v1/attempts/{attemptId}/diagnostics`**, no request body.

200 response for the submission above:

```json
{
  "attemptId": "30000000-0000-4000-8000-000000000001",
  "exerciseId": "20000000-0000-4000-8000-000000000001",
  "exerciseVersion": "exercise-v1",
  "responseStatus": "evaluated",
  "isCorrect": false,
  "correctValue": false,
  "ruleVersion": "rules-v1",
  "violations": [
    {
      "violationIdentifier": "AND_FALSE_OPERAND_ACCEPTED",
      "evidence": {
        "operationPath": "/",
        "subformula": "p ∧ q",
        "variableAssignment": {
          "p": true,
          "q": false
        },
        "operandValues": [
          true,
          false
        ],
        "observedValue": true,
        "expectedValue": false,
        "responseSource": "finalValue"
      }
    }
  ],
  "targetConnective": "conjunction",
  "difficultyLevel": 2,
  "currentDifficulty": 2,
  "consecutiveFailures": 1,
  "mastery": {
    "status": "not-mastered",
    "mastered": false,
    "sufficientEvidence": false,
    "scoredCount": 1,
    "correctCount": 0,
    "accuracy": 0
  },
  "remediation": {
    "targetConnective": "conjunction",
    "difficulty": 2,
    "generateExplanation": true,
    "practiceCount": {
      "min": 2,
      "max": 3
    },
    "action": "assign-practice"
  }
}
```

All evidence keys above are required [P]. `operandValues` contains one boolean for negation or two booleans in left/right order for binary operations. `responseSource` is `finalValue` for the root or `intermediateValues` for an explicitly observed intermediate operation. Formula/path/assignment must match the immutable exercise; observed value must match the parsed submitted value; expected value must be independently computed. Each identifier must match its Section 3 truth-table condition. A JSON object alone is not sufficient validation.

Allowed `violationIdentifier` values (no additions):

```text
NEG_TRUE_NOT_INVERTED
NEG_FALSE_NOT_INVERTED
AND_ALL_TRUE_REJECTED
AND_FALSE_OPERAND_ACCEPTED
OR_TRUE_OPERAND_REJECTED
OR_ALL_FALSE_ACCEPTED
IMP_COUNTEREXAMPLE_ACCEPTED
IMP_TRUE_CASE_REJECTED
IFF_MATCH_REJECTED
IFF_MISMATCH_ACCEPTED
```

An incorrect compound final answer can return `isCorrect: false` and `violations: []`: incorrectness is known, but a specific violation may not be supported. Do not infer hidden intermediate responses, a persistent misconception, or a newly incorrect downstream operation from a propagated error. Where operation attribution is ambiguous under pending rules, omit the unsupported violation. Array order implies no remediation priority.

Missing/unparseable final responses return `correctValue: null`, `isCorrect: null`, and `violations: []` in this initial contract. Independently assessing partial responses in that situation is deferred. A correct final answer does not necessarily establish sound intermediate reasoning; any intermediate violation still requires direct evidence. GET also returns the mastery/remediation snapshot saved with that attempt, not the latest mutable progress state. Legacy attempts without a snapshot retain the original diagnostic-only shape.

## 5. Record a CTA task result

**POST `/api/v1/students/{studentId}/cta-task-results`** — authorized assessor only.

Request:

```json
{
  "assessmentReference": "instrument-administration-reference",
  "taskReference": "instrument-task-reference",
  "rubricVersion": "cta-section-3.8.3-v1",
  "evidence": "Student task response or a stable reference to retained task evidence.",
  "scores": {
    "logicalAccuracy": 3,
    "reasoningExplanation": 4,
    "connectiveApplication": 3,
    "transferToCodeContext": 2
  }
}
```

All fields are required. Each score is an integer from 1 through 4, with no zero, fractional rating, or inferred default. References must identify an actual administration and a task from its assessment instrument; the example strings are not instrument definitions. The scorer supplies ratings using the rubric's anchors; neither AI nor a truth-value comparison fills them automatically. Assessor identity is resolved from authenticated authorization context, not from request JSON.

201 response:

```json
{
  "ctaScoreId": "60000000-0000-4000-8000-000000000001",
  "studentId": "10000000-0000-4000-8000-000000000001",
  "assessmentReference": "instrument-administration-reference",
  "taskReference": "instrument-task-reference",
  "rubricVersion": "cta-section-3.8.3-v1",
  "assessorReference": "authenticated-assessor-reference",
  "evidence": "Student task response or a stable reference to retained task evidence.",
  "scores": {
    "logicalAccuracy": 3,
    "reasoningExplanation": 4,
    "connectiveApplication": 3,
    "transferToCodeContext": 2
  },
  "taskTotal": 12,
  "taskMaximum": 16,
  "recordedAt": "2026-09-19T08:05:00Z"
}
```

`taskTotal` is calculated, not accepted from the client or duplicated in storage. One row per student/administration/task is a proposed uniqueness convention; conflicting submissions return 409. Rescoring/version history and multi-rater handling are not defined by this first pass.

The established aggregate is the sum across the three task types, maximum 48, converted as `(total / 48) × 100`: 85–100% High Transfer, 70–84% Moderate, 55–69% Partial, below 55% Minimal. Do not calculate a complete-assessment result from fewer than three identified instrument tasks or manufacture zero scores for missing tasks. This endpoint returns a task score only. Aggregate reporting, fractional-band treatment, actual task definitions, and administration registry validation remain to be specified; no aggregate or transfer-category column is added. CTA scores do not update connective mastery.

## 6. Internal AI exercise candidate contracts (removed 2026-11-25)

> **Removed (author decision 2026-11-25):** AI-generated exercise variants were removed from the system. `AIExerciseService`, `generateExerciseVariant`, the exercise prompt, the AI candidate storage and the batch scripts no longer exist; every `ai-rule-validated-*` exercise is retired, and `ai_generation_logs` keeps historical rows only. AI is used only for feedback explanations. This section is kept as a record.

Feedback association: the internal `explainAttempt` method returns `{ attemptId, exerciseId, status, explanation }`, with IDs taken only from its authorized diagnostic lookup. This envelope is constructed locally after the awaited provider call, using IDs captured before that call. All feedback statuses retain this association; lookup/authorization errors still propagate. No identifying fields are added to the provider payload. The lower-level `explainDiagnostic` return remains `{ status, explanation }`.

Implementation update: mock-only application services now generate and validate candidates without storage. `ai-exercise.service.js` returns `{ pending, result }` using the states below; its IDs are transient. `ai-feedback.service.js` returns a separate explanation from an owner-scoped diagnostic, without altering assessment fields. Provider interfaces and versioned templates live in `integrations/ai/`; a [rendered feedback example](ai-feedback-prompt-example.md) is available for review. Difficulty remains omitted and explicit difficulty arguments are rejected. Requested root-connective matching is a generation convention, not mastery attribution. No real provider or AI-content persistence is connected.

These are **server-internal message shapes**, not public endpoints. Browser clients and LLM outputs cannot declare an exercise valid. The AI integration layer returns an untrusted candidate; the deterministic validation boundary produces a separate result. Difficulty requests and labels are deliberately absent until classification rules are defined.

Pre-validation message:

```json
{
  "generationId": "50000000-0000-4000-8000-000000000001",
  "kind": "exercise",
  "promptVersion": "exercise-prompt-v1",
  "validationStatus": "pending",
  "candidate": {
    "formula": "p ∧ q",
    "variableAssignment": { "p": true, "q": false },
    "proposedCorrectValue": false
  }
}
```

The integration service supplies `generationId`, `kind`, `promptVersion`, and state; only the candidate content comes from the LLM. Names/types are [P]. Candidate shape requires nonempty formula text, a variable-to-boolean object, and a proposed boolean answer. These are minimum exercise-evaluation data, not difficulty or mastery metadata. A schema-invalid output becomes a failed generation with sanitized failure evidence, not an exercise.

Post-validation success:

```json
{
  "generationId": "50000000-0000-4000-8000-000000000001",
  "validationStatus": "passed",
  "validation": {
    "ruleVersion": "rules-v1",
    "evidence": {
      "formulaParsed": true,
      "assignmentComplete": true,
      "computedCorrectValue": false,
      "answerMatches": true
    }
  },
  "exercise": {
    "exerciseId": "20000000-0000-4000-8000-000000000001",
    "version": "exercise-v1",
    "formula": "p ∧ q",
    "variableAssignment": { "p": true, "q": false },
    "correctValue": false
  }
}
```

Post-validation failure (example: candidate proposed true for the same assignment):

```json
{
  "generationId": "50000000-0000-4000-8000-000000000002",
  "validationStatus": "failed",
  "validation": {
    "ruleVersion": "rules-v1",
    "evidence": {
      "formulaParsed": true,
      "assignmentComplete": true,
      "computedCorrectValue": false,
      "answerMatches": false,
      "reason": "Candidate answer disagrees with deterministic evaluation."
    }
  },
  "exercise": null
}
```

Validation evidence is a discriminated object [P]: parse/schema/assignment failures carry a nonempty `reason` and checks actually performed, omitting unavailable evaluation values. No fabricated computed result is recorded for a failed parse. Success requires the checks shown above and a valid supported propositional formula with exactly the required variable assignments. This draft's “passed” means logic validation within this limited scope, not confirmed difficulty classification or full adaptive-assignment eligibility. Future assignment must still obey the finalized difficulty policy.

Persistence mapping: candidate content is stored under `ai_generation_logs.payload.candidate`; validation output maps to `validation_rule_version` and `validation_evidence`. On a schema failure, payload may instead contain a sanitized `parseFailure` description. Pending/failed candidates have no exercise row/reference. Successful promotion inserts the validated exercise and changes the log to `passed` with its exercise reference in one transaction. Invalid output never enters the exercise bank. External AI requests occur outside that transaction. Validation state is writable only by backend validation orchestration; SQL shape checks alone do not prove logical correctness.

For the established feedback-log use case, `kind: "feedback"` requires an `attemptId`; payload is proposed as `{ "explanation": "sanitized text" }`. Its validation evidence concerns response structure/sanitization, not a claim that an LLM explanation is formally proven. A feedback API and semantic quality scoring are outside this contract. Failed provider calls and usage accounting can be specified separately; this table is not a complete provider telemetry design.

## 7. Migration boundaries and integrity

The initial migration creates six domain tables: `students`, `exercises`, `attempts`, `violation_records`, `ai_generation_logs`, and `cta_scores`. The migration runner and PostgreSQL client are implemented; initial and credential migrations have been applied in the isolated embedded test database. Live application requires DATABASE_URL. The runner additionally maintains a schema_migrations ledger.

| SQL table | API mapping / constraints |
| --- | --- |
| `students` | `id` → `studentId`; identity placeholder only |
| `exercises` | Snake-case counterparts of the internal validated exercise fields; immutable content/version by application contract |
| `attempts` | Authenticated student/exercise FKs, original response, nullable evaluation fields, rule version and timestamp |
| `violation_records` | Attempt FK, exact identifier allowlist, evidence object; parent attempt provides rule version |
| `ai_generation_logs` | Kind, optional attempt/exercise FKs subject to state constraints, sanitized payload and validation metadata |
| `cta_scores` | Student FK, instrument/assessor/rubric references, retained evidence, four range-checked scores, task uniqueness |

All foreign keys use the default restrictive deletion behavior; no cascaded loss of research history is proposed. SQL enforces identity references, mandatory fields, score ranges, identifier allowlists, and basic state/null consistency. Application validation must additionally enforce evidence structure and provenance, truth-table conditions, exercise immutability, response parsing, exercise/attempt correct-value agreement, authorization, and legitimate instrument references. The six-table constraint intentionally leaves assessor and instrument references without registry foreign keys; this limitation must be addressed before production assessment delivery.

Migration 003 implements the authorized difficulty, mastery window, and remediation state. Historical attempts without an explicitly recorded target are not silently attributed or included in the new evidence window.

## Deterministic adaptive state (migration 003)

POST retains the response-only request body and adds `targetConnective`, `difficultyLevel` (this attempt's classified exercise difficulty), `currentDifficulty` (post-decision practice level), `consecutiveFailures`, `mastery`, and `remediation` to the 201 response. These are server-owned; client overrides remain rejected. GET diagnostics returns the same immutable adaptive snapshot alongside diagnostic evidence.

`mastery` contains `status`, `mastered`, `sufficientEvidence`, `scoredCount`, `correctCount`, and `accuracy` (null for no scored evidence). It uses the latest five scored attempts for this student and pre-assigned target, including the current attempt. Four of five correct establishes mastery; missing/unparseable responses do not enter the window or change the failure count. Correct scored responses reset failures; incorrect scored responses increment them. Unsupported diagnoses still count for accuracy/failures, but produce no violation pathway.

`remediation.action` is `assign-practice`, `drop-difficulty`, `advance`, or `no-action`. The result also supplies `targetConnective`, `difficulty`, `generateExplanation`, and `practiceCount` (2-3 range or null); no-action/advance include a reason. `generateExplanation` is an instruction for future orchestration, not an AI call. No exercises are actually assigned by this step. Existing pure rules drop one level on each supported failure at a count of three or more, with a Level 1 floor; failure counts remain consecutive until a correct response. A correct retry advances without automatically promoting difficulty. Retry is derived from the latest scored same-exercise attempt, never client supplied.

Progress initializes at the first submitted exercise's classified difficulty, then follows remediation transitions rather than being overwritten by subsequent exercise difficulty. Stored exercise difficulty, if provided, must match the classifier. The service rejects missing target metadata or inconsistent stored difficulty as a sanitized server error without writing an attempt. Migration 003 intentionally leaves legacy exercise targets null: authors must populate them explicitly before new submissions. Historical targetless attempts are excluded from mastery until a separate authorized attribution/backfill is performed.

The repository locks the student's connective progress row before inserting an attempt, then saves diagnostics, recomputes history, updates progress, and saves the response snapshot in one transaction. A database-generated attempt sequence supplies deterministic ordering; gaps from rollbacks are harmless. Concurrent requests for the same student/connective serialize; the unique composite key isolates students and connectives. Failures roll back all related writes. Exercise revisions and their target assignments are treated as immutable content.

Apply with `npm run migrate` from backend in the deployment environment, then explicitly provision exercise targets. Migration 003 is verified against embedded PostgreSQL; this change does not itself run migrations against the deployment database.

## Exercise candidate generation v2

`createAIExerciseService({ provider: new OpenAIProvider(), exerciseCatalog: repositories.exerciseCatalog }).generate({ connectiveType, difficulty })` requests a new formula at Level 1, 2, or 3. `OpenAIProvider.generateExerciseVariant` supports both the existing object interface and `(connectiveType, difficulty)`. The catalog is required for level-constrained generation; without it generation fails closed. This is an application-service entry point, not a new public route or automatic storage operation.

The exercise prompt supplies the named policy boundaries for each independent dimension, the max-band combination rule, a root-connective requirement, exact Boolean assignment/answer fields, and a maximum formula length of 256 characters. The feedback-v4 baseline is unchanged. The server checks the exact candidate schema, formula length, complete parsing, exact Boolean assignments, independently computed answer, requested root connective, actual classified difficulty, and exact formula duplicates across stored exercises and known manual fixtures. A wrong claimed answer or level rejects the entire candidate. No repair, relabeling, or automatic acceptance occurs.

Provider malformed-JSON/shape retry remains bounded by its shared 4500 ms deadline. The application service additionally bounds catalog lookup, generation, and fallback selection by a 4500 ms deadline. Semantic validation failure immediately falls back; it does not trigger another paid request. Before generation, eligible stored fallback exercises are independently revalidated for the requested root, target, difficulty and answer. If none passes, return unavailable. Catalog errors also fail closed. The catalog snapshot does not prevent a concurrent duplicate insert: a future storage transaction must repeat the duplicate check before storing new content.

The result remains `{ pending, result }`. `pending` is null if no candidate arrived. `result.validationStatus` and `result.validation.evidence` describe the GENERATED candidate, even when rejected. New `result.source` is `generated`, `fallback`, or `unavailable`. `result.exercise` is either the independently validated generated candidate, a revalidated stored exercise retaining its original ID/version, or null. A failed candidate with a non-null fallback is not a validation pass. Exercise payloads include authoritative `correctValue`, `targetConnective`, and `difficultyLevel`. Generated IDs remain transient until a separate persistence step. Review provenance/instructional quality is not certified by logical validation.

The 35-word feedback limit does not apply to exercise formulas. Exercise format is bounded by the 256-character formula limit and strict assignment/JSON schema instead. Existing mock-only calls omitting difficulty remain a legacy harness; production callers must supply a level and catalog. No assessment flow makes AI calls as part of this change.

## Phase 2 exercise display and explanations

Authenticated `GET /api/v1/exercises` returns `{ exercises: [...] }` for catalog entries with a pre-assigned target. `GET /api/v1/exercises/{exerciseId}` returns one display object, or 404. Each display object includes exerciseId, version, formulaTex (server-rendered AST-to-KaTeX input), variableAssignment, targetConnective, difficultyLevel, and intermediateSteps. Each intermediate step has operationPath and formulaTex, ordered child-before-parent. Root is answered via finalValue. Correct answers and intermediate evaluated values are never included in these responses.

Authenticated `POST /api/v1/attempts/{attemptId}/explanation` accepts no diagnostic content. It retrieves the authenticated owner's persisted diagnosis through explainAttempt and returns `{ attemptId, exerciseId, status, explanation }`. The first supported violation is explained. Other owners receive 404. Production injects OpenAIProvider; generation retains the 4.5-second provider deadline and existing server content validation. Status is generated, reviewed, unavailable, or not-applicable. Reviewed text requires an application-supplied reviewedFeedback catalog; none is currently configured in production, so failures return unavailable rather than fabricated reviewed content. This request is separate from the attempt transaction and never changes scoring or mastery.

The UI waits for the attempt, retrieves diagnostics, and requests an explanation only if a supported violation exists. Loading and unavailable states preserve the saved scoring result. Remediation messages direct students to catalog entries for the returned target/level; they do not claim automatic assignment, generation, or difficulty promotion. Correct retry advance means another question, not an increased level. The catalog chooser shows an explicit empty state for missing coverage.

## Feedback request audit (migration 004)

Production explainAttempt requests are logged to feedback_request_logs after owner-scoped retrieval and before provider invocation. Each request gets its own UUID; repeated calls for one attempt create separate rows. Columns: id, attempt_id (FK), violation_identifier (nullable for no violation), outcome, provider, model, prompt_version, fallback_version, explanation, requested_at, completed_at. Outcomes are pending, generated, fallback, unavailable, and not-applicable. API status reviewed maps to audit outcome fallback; the frontend contract is unchanged. Provider/model identify the configured generator, including when it fails; fallback text is not attributed to that model. No credentials or provider error bodies are logged.

A pending row survives process interruption. Completion persists the exact delivered explanation. Audit write failures fail the request rather than silently delivering unaudited feedback. Unauthorized or nonexistent attempts are rejected before any generation and do not create feedback records. Older unlogged requests cannot be reconstructed retrospectively.

Fallback content in backend/src/config/reviewed-feedback.js is approved and active: FALLBACK_APPROVED=true, version feedback-fallback-author-reviewed-v1. Review status is author-reviewed (AI-assisted drafting, approved by the thesis author); no expert review is claimed. All ten explanations are 28-30 words. A live forced-invalid-key HTTP test returned the correct reviewed explanation and persisted outcome fallback in 898 ms; evidence is in docs/feedback-audit/forced-failure.json.

## Phase 3 progress dashboard

Authenticated `GET /api/v1/progress` returns `{ connectives: [...] }` in the canonical five-connective order. Each row has connectiveType, hasAttempts, currentDifficulty, masteryStatus, and mastery (the existing saved assessment snapshot: status, mastered, sufficientEvidence, scoredCount, correctCount, accuracy).

The read layer joins student_connective_progress with the latest attempt adaptive_result in one database snapshot, scoped solely by the authenticated student's ID. It does not change policy or recalculate scores. No schema changes or AI calls are involved. Untouched connectives return hasAttempts=false, currentDifficulty=null, masteryStatus=not-mastered, zero evidence counts and accuracy=null. An unscored attempt may establish state while still having zero scored evidence; the UI distinguishes this from no attempts. Accuracy before five scored attempts is displayed as provisional evidence, not mastery. Refresh/remount fetches the latest committed state.

Frontend route `/progress` is protected and linked from both the home shell and practice navigation. Cards show mastery, stored difficulty, recent accuracy with a simple accessible meter, and correct/scored counts. Practice links filter the existing catalog by connective and assigned difficulty; untouched connectives omit the level filter. Empty catalog coverage remains visible rather than invented.

## Authentication rate limits

`express-rate-limit` protects POST /api/v1/auth/login (10 requests per IP per 15 minutes) and POST /api/v1/auth/register (15 requests per IP per 15 minutes). Independent counters include successful, failed, and malformed submissions. Middleware runs before JSON parsing and credential processing. Other endpoints do not consume these quotas.

Blocked requests return HTTP 429 with `{ "error": { "code": "AUTH_RATE_LIMITED", "message": "Too many sign-in attempts. Please wait up to 15 minutes before trying again." } }` (registration uses "registration" instead of "sign-in"). Responses include standard RateLimit headers; blocked responses include Retry-After seconds. The frontend's existing error handler displays this message.

Limits use the middleware's default in-memory store: appropriate for the current single backend process, reset on restart, not shared across replicas. Use a shared store before multi-instance deployment. Express trust proxy remains disabled; IP comes from the direct connection, with standard middleware IPv6 subnet handling. A deployed reverse proxy needs an explicitly trusted proxy configuration matching the actual topology; do not blindly trust arbitrary forwarding headers. The local Vite proxy naturally shares the loopback allowance during testing.

Configuration: src/security/auth-rate-limits.js (relative to backend). Reference: https://express-rate-limit.mintlify.app/reference/configuration

## Fixed pretest/posttest sessions

See [test-mode.md](test-mode.md) for the separate authenticated test API, complete ordered submission, delayed score results, and isolated diagnostic storage. Practice attempt contracts remain unchanged.

## Test carry-over to a newer version (migration 017, 2026-11-29)

A session started on a set when the student has a submitted session of the same kind on another set lists the shared questions (same exercise) with `carried: true` and gives `carriedCount`. `POST /api/v1/tests/sessions/:id/submit` then takes `answers` for the other questions only, in test order (timing positions stay those of the full test); the carried answers are copied unchanged from the earlier session and marked with `carried_from_session`. If every question is shared, nothing carries and the full test is asked. See docs/test-sets-v6.md.

## CTA (ordered multiple choice)

The implemented interface and endpoints are documented in [cta-interface.md](cta-interface.md). Since 2026-11-25 the CTA is ordered multiple choice, scored automatically on submit; the researcher rating endpoints have been removed. The earlier CTA-result contract above remains a historical specification.

## Session role and the read-only admin dashboard (migration 016, 2026-11-25)

All routes need a valid JWT; without one they answer 401.

| Method and path | Who | Response |
| --- | --- | --- |
| GET `/api/v1/session` | any signed-in account | `{ role: "admin" \| "student" }`. Answered before the consent gate, so the frontend can choose the admin dashboard or the student flow. |
| GET `/api/v1/admin/participants` | admin | `participants`: one row per participant: code, consent, pre-test submitted, practice attempts, post-test submitted, CTA submitted, pre %, post %, gain. |
| GET `/api/v1/admin/misconceptions` | admin | `misconceptions.{pretest, practice, posttest}`: total, top mistake codes with their titles, and counts per connective. |
| GET `/api/v1/admin/mastery` | admin | `mastery`: participants, and how many mastered each connective. |
| GET `/api/v1/admin/cta` | admin | `cta`: n, raw and CTA% (M, SD, median), bands, and mean level per question, hardest first. |
| GET `/api/v1/admin/summary` | admin | `summary`: the headline results of the Chapter 4 report: complete datasets, pre/post means and gain, the paired test (t-test or Wilcoxon), Hake g, CTA mean and bands, Cronbach's alpha, Objective 5 correlation, practice mistakes per connective, timing-flag count, and pre/post % per connective. |
| GET `/api/v1/admin/students/:code` | admin | One participant: summary row, practice attempts, correct answers and mastery per connective, and mistake codes by phase. 404 for unknown codes and test accounts. |


Every admin response except the student detail also carries `generatedAt`, `studyForms` and `excluded` (the number of test accounts left out).

Errors:
- **403 `FORBIDDEN`:** a non-admin account calling any `/admin` route.
- **405 `METHOD_NOT_ALLOWED`:** any method other than GET on an admin route. The dashboard is read-only, and the data is read in one READ ONLY transaction.
- **403 `ADMIN_ACCOUNT`:** an admin account calling any student route.

Every figure comes from `analyzeStudy` (`backend/src/analysis/study-analysis.js`), the analysis behind `scripts/analyze-study.js`. Admin accounts are never exported, and test accounts are in no statistic. Responses carry participant codes or pseudonyms, never names, emails or account IDs.
