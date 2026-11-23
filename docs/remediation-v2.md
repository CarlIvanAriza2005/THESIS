# Remediation v2: misconception episodes and the Study Plan

**Status: PARTLY APPROVED.** Adviser-approved, as reported by the author on 2026-11-23: the remediation-v2 constants (`REMEDIATION_RESOLVE_STREAK` = 3, `REMEDIATION_ESCALATE_RELAPSES` = 2) and the five remediation-proposed templates. Still pending: the level fallback and the ten Study Plan titles (see "What needs approval" below). Implemented 2026-10-21 behind `STUDY_PLAN` (default `off`; only `on` enables it, and any other value stops startup). The evaluation configuration in `render.yaml` does not enable it. Nothing here changes grading, `mastery-v2`, `profile-v1`, difficulty, consecutive-failure handling, practice targeting, or the AI prompts.

## What it adds

Remediation is tracked per **misconception type** (the 10 violation identifiers), not per connective or course. Each detected misconception becomes an episode: open, practice, verify, then resolve or flag for support.

| Step | Rule (`remediation-v2`) |
| --- | --- |
| Detect | Existing: every wrong step is recorded with its violation identifier and operand values. |
| Open | When the approved `profile-v1` marks a violation persistent (3 of the latest 5 scored attempts). No new trigger threshold. |
| Review | The Study Plan shows the author-reviewed correction text for that misconception (`reviewed-feedback.js`) under a neutral title (`misconception-titles.js`, pending review). |
| Practice | Up to 3 **discriminating** exercises: items where a student holding the misconception would answer some step wrongly, decided by the real diagnostic engine. Items revealing it at the final answer come first, and structures are interleaved. Items come from the student's current level for that connective, else the **nearest level above** that has any. Level 1 can never present an implication counterexample or a biconditional mismatch. Exercises tried since the episode opened are avoided while others remain. Reserved test items, including renamed or swapped copies, are excluded. |
| Verify | Each later attempt that answers a step exposing the misconception correctly adds 1 to the streak. A wrong answer at such a step resets it and counts a relapse. Unanswered or unparseable steps are not evidence. |
| Resolve | `REMEDIATION_RESOLVE_STREAK` = 3 consecutive correct attempts. |
| Escalate | `REMEDIATION_ESCALATE_RELAPSES` = 2 relapses: shown as "Needs extra help", with a suggestion to ask the instructor. |
| Reopen | If a resolved misconception becomes persistent again, a new episode opens. |

Episodes are **derived on every request** from the student's stored attempts (`historyForRemediation`), so they cannot drift from the evidence and need no migration.

## API and interface

- `GET /api/v1/study-plan` (authenticated, consent and active-test guards, owner-scoped) returns `{ status: 'disabled' }` when off. When on, it returns episodes with title, connective, status (`open`, `needs-support`, `resolved`), streak, relapses, and, for unresolved ones, the review text and focused practice (exercise IDs and levels only; no formulas or answers).
- `/study-plan` page, linked from Progress only when the plan is on and has open items (not in the navigation bar). Student-facing text describes "answer patterns", not beliefs.

## Item supply

See [remediation-supply-report.md](remediation-supply-report.md). After decision C1, Level 2 had no discriminating items for the implication and biconditional misconceptions, because the formal test items occupy 9 of the 10 two-variable formula meanings. Five Level 2 templates were added to fill the gap: `(p→q)→p`, `p→¬p`, `(p↔q)↔p`, `(p∧q)∨p`, `(p∨q)∧p` (source `remediation-proposed`, **adviser-approved, as reported by the author on 2026-11-23**). Each is verified not to overlap any test item, gives varying answers, and exposes both misconceptions of its connective at the final answer. Each simplifies to a single variable, so a student could notice the pattern; every step must still be answered.

## What needs approval before enabling

1. ~~The thresholds (resolve after 3, flag after 2 relapses).~~ Adviser-approved, as reported by the author on 2026-11-23. Episodes open on the already-approved `profile-v1` persistence rule.
2. The level fallback (current level, else the nearest level above). **Pending.**
3. ~~The five remediation-proposed templates~~ (adviser-approved, as reported by the author on 2026-11-23) and the ten Study Plan titles (**pending**).

Template rows were populated on local `thesis_dev` on 2026-11-24 (165 items). Practice-visible items went from 16 to 181, and only `IMP_COUNTEREXAMPLE_ACCEPTED` and `IFF_MISMATCH_ACCEPTED` at Level 1 have no discriminating item, which Level 1 cannot present by design. Production gets the rows through the content copy.

## Measurement export

`node --env-file=.env scripts/export-remediation-metrics.js [--out DIR]` writes `episodes.csv`, `students.csv`, and `summary.json` to `exports/remediation-<timestamp>/` (Git ignores `exports/`). Handle the files as research data.

- **Cohort:** only students with a recorded research consent (`research_acknowledgments`, migration 009). Without that table the export refuses. `--all-students-for-testing` includes everyone and labels the output "NOT FOR RESEARCH USE".
- **Privacy:** student IDs are replaced by HMAC pseudonyms. Set `EXPORT_PSEUDONYM_KEY` (16+ characters) for pseudonyms that stay stable across exports; otherwise a random key is used and exports can't be linked. No email, formula, assignment, or answer is exported.
- **Safety:** everything is read in one READ ONLY transaction (tested: no write statements are issued).
- **Per episode:** misconception, status, the attempt that opened and resolved it, attempts to resolve, relapses, escalation, and the proportion of attempts testing that misconception answered wrongly before opening, after opening, and after resolution (recurrence).
- **Per student:** practice attempts, episodes opened and resolved, pre-test and post-test scores, and reconstructed sessions: `sessions`, `sessionMinutes`, `practiceSessions`, and `testsInOneSession` (pre-test, all practice and post-test in one session; empty when a test is missing). Durations only; no timestamps are exported.
- **Sessions:** reconstructed from timestamps in `src/analysis/sessions.js`. Activity separated by more than `SESSION_GAP_MINUTES` = 20 minutes starts a new session; a gap of exactly 20 joins. A submitted test counts as continuous activity from start to submission, so a long test never splits a session; a practice attempt counts at its submission time, so time before the first and after the last attempt in a session is not observed. This is an analysis constant; the running system does not use it.
- **Summary:** per-misconception resolution rate, median attempts to resolve, mean rates before and after, and how many resolved episodes recurred; session counts (students with one session, median sessions and minutes, students with both tests in one session). It also records the rule versions, thresholds, the session gap, and caveats.

**Caveats** (also written into `summary.json`): episodes are derived retrospectively with remediation-v2 rules, whether or not the Study Plan was enabled or viewed, because Study Plan exposure is not logged. Samples per student are small. The figures describe what happened, not what caused it. On `thesis_dev` (no migration 009) the default export refuses, as intended.

## Not yet built

- Logging of Study Plan views, needed to separate the effect of showing the plan from the detection alone.
- Worked examples on review cards (content would need review).
- Control items mixed into focused practice.

## Tests

`tests/unit/remediation-episodes.test.js`, `tests/unit/study-plan.test.js`, `tests/integration/study-plan.test.js` (a real student on PGlite: detection, focused practice, resolution, owner isolation, reserved-item exclusion, active-test blocking), and `frontend/tests/study-plan.spec.js` (mocked). Raising the resolve threshold to 4 fails 5 of these tests.
