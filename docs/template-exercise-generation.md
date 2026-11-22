# Template-based exercise generation

Implemented 2026-10-19 (Workstream B). No database outside isolated test databases was written, and nothing was deployed.

## Why templates

The recorded AI batches accepted 2 of 25 Level 1 candidates. 20 of the 23 rejections were for difficulty: the model wrote `p ∧ q` (two variables, so Level 2) when Level 1 requires one connective and one distinct variable. Level 2 samples accepted 0 of 3 and 1 of 3, with wrong claimed answers among the failures. These are small samples, not a measured acceptance rate for the model in general.

Template generation does not ask a model for formulas or answers. It starts from fixed formula structures, lists every variable assignment, computes each answer with the existing truth evaluator, and runs every item through the existing validator: parser, evaluator, root-connective check, difficulty classifier, and duplicate check. The difficulty definitions, grading, and mastery rules are unchanged. AI remains responsible for explanations only. The existing AI candidate path still exists for scripts, and its answers were already recomputed deterministically.

## Components

| File | Role |
| --- | --- |
| `backend/src/config/exercise-templates.js` | 44 structures with target connective, intended level, and source label (`template-v1`) |
| `backend/src/domain/logic/exercise-identity.js` | Notation- and variable-name-insensitive identities |
| `backend/src/domain/logic/exercise-candidate-validator.js` | Shared validator; duplicate check now uses identities (`exercise-validation-v3`) |
| `backend/src/domain/logic/template-exercise-generator.js` | Pure, deterministic generation and coverage summary |
| `backend/src/persistence/store-template-exercises.js` | Locked, transactional storage, with a dry-run option |
| `backend/scripts/populate-template-exercises.js` | Operator script, dry run unless `--write` is passed |

## Duplicate identity

- **formulaKey:** JSON of the parsed AST, the same convention the reserved-test-item table uses. Normalizes notation (`¬(p)` = `¬p` = `!p`, `&` = `∧`), whitespace, and redundant parentheses.
- **structure:** the AST with variables renamed by first occurrence (`x1`, `x2`, …). `p ∧ q`, `a ∧ b`, and `q ∧ p` share one structure. `p ∧ ¬q` and `¬p ∧ q` are different structures, as are `p ∧ p` and `p ∧ q`.
- **item:** structure plus the assignment values in canonical variable order.

A matching item is a **true duplicate** and is rejected. This includes renamed copies (`¬q {q:T}` = `¬p {p:T}`) and reordered copies (`q ∧ p {q:T, p:F}` = `p ∧ q {p:T, q:F}`). A matching structure with a new assignment is accepted but marked `assignmentVariant: true`. The generator reports `structureCount` separately from the item count, so assignment variants can't be presented as structural diversity. Duplicates are filtered out per structure before items are interleaved round-robin. Taking N items therefore covers min(N, structures that still have new items) distinct structures, even when a structure's first assignments already exist.

Duplicates are checked against the catalog, the manual fixtures, and **reserved test items**. That means renamed or reordered copies of pretest/posttest items can't become practice items. Read-time exclusion of reserved items is unchanged.

Behavior change: the previous check compared raw formula text. It accepted `¬(p)` when `¬p` existed, but rejected the same formula with a different assignment. Both now follow the identities above.

## Availability per connective and level

From `summarizeTemplateCoverage()` before catalog state is applied. **Structures** counts distinct shapes; **items** includes assignment variants.

| Connective | L1 structures / items (T:F) | L2 structures / items (T:F) | L3 structures / items (T:F) |
| --- | --- | --- | --- |
| Negation | 1 / 2 (1:1) | 5 / 16 (7:9) | 4 / 26 (12:14) |
| Conjunction | 1 / 2 (1:1) | 4 / 16 (4:12) | 3 / 24 (7:17) |
| Disjunction | 1 / 2 (1:1) | 4 / 16 (12:4) | 3 / 24 (19:5) |
| Implication | 1 / 2 (**2:0**) | 4 / 16 (12:4) | 4 / 32 (24:8) |
| Biconditional | 1 / 2 (**2:0**) | 4 / 16 (8:8) | 4 / 32 (16:16) |

Total: 44 structures, 228 items. With the 28 author-reviewed exercises and the manual fixtures as the existing catalog, 201 of 228 items are new and 27 are skipped. Those 27 are exactly the 27 distinct author items, so every author item is covered by a template. The author set contains one internal renamed duplicate (`¬q {q:T}` and `¬p {p:T}`); existing rows were not changed.

Limits that follow from the current definitions:

- **Level 1 has exactly one possible structure per connective** (`¬p`, `p∧p`, `p∨p`, `p→p`, `p↔p`), because the root must be the target connective and only one variable is allowed.
- **Level 1 implication and biconditional are tautologies.** Their answer is always True.
- Answer balance is uneven in some cells (for example, disjunction L3 has 19 True to 5 False). Use a balanced subset if the cell's answer distribution matters.

## Template provenance

- `author-reviewed` (19 structures): appear in `docs/author-exercises-28/input.json`. Author-reviewed, not expert-reviewed.
- `author-approved` (4): `p∧p`, `p∨p`, `p→p`, `p↔p`, approved by the author on 2026-10-19.
- `engineering-proposed` (21): added for structural diversity. Adviser-approved, as reported by the author on 2026-10-21.

**Excluded from practice (adviser decision C1, 2026-10-21):** the 17 templates identical or logically equivalent to a formal pre-test/post-test item (`TEST_OVERLAP_EXCLUDED` in `exercise-templates.js`). Population skips them and lists them as `excludedTemplates`. The availability table above describes the full catalog; see [test-overlap-report.md](test-overlap-report.md) for the remaining Level 2 coverage.

## No fallback across levels

A connective/level cell with no valid templates returns `status: 'unavailable'` with a reason, and no exercises. A cell whose items all already exist returns `unavailable` with "No new template exercises remain". The generator never substitutes another level. A template whose actual level or root differs from its declared one is rejected with evidence, not moved to another cell.

## Operating the script

```powershell
cd backend
node --env-file=.env scripts/populate-template-exercises.js --per-cell 6      # dry run, prints the plan
node --env-file=.env scripts/populate-template-exercises.js --per-cell 6 --write
```

Confirm the target `DATABASE_URL` and review the dry-run output before using `--write`. Dry run uses a `REPEATABLE READ READ ONLY` transaction: it takes no locks and issues no `INSERT`s, and PostgreSQL rejects any write in that mode. `--write` takes the same table locks as AI candidate storage and commits. Stored rows use version `template-v1:<templateId>`. No `ai_generation_logs` row is written, because no model was involved.

Each connective/level cell is its own transaction (`populateTemplateCatalog`, which the script wraps). If a run fails partway, finished cells stay committed and the failing cell rolls back. A rerun then completes the remaining cells and skips what is already stored; this is tested with a simulated outage.

Identity keys never coerce values. A formula/assignment pair with a missing, extra, or non-Boolean value is rejected. An existing catalog, fixture, or reserved entry that can't be parsed or identified stops validation with `Existing exercise <index> is invalid`, so it can't be silently skipped or produce a false duplicate. All 60 existing items in `thesis_dev` pass this check.

Rerunning is idempotent at the item level. Already-stored items are detected as duplicates and skipped, and a cell with nothing new returns `unavailable` without writing (covered by `tests/integration/template-exercises.test.js`).

### Dry run on 2026-10-19

The target was `localhost:5432/thesis_dev`, the local development database from `backend/.env`. It isn't the Render or evaluation database, and only dry-run mode was used. The database had 40 exercises, 20 reserved test items, no `template-v1` rows, and 8 applied migrations; `009_research_acknowledgments` was not applied. After the dry runs it still had 40 exercises and 0 template rows.

| Mode | Planned inserts | Skipped as duplicates | Unavailable cells |
| --- | --- | --- | --- |
| All items | 194 | 34 | negation L1: both `¬p` items already exist |
| `--per-cell 6` | 68, with every cell covering all of its structures that still have new items | 34 | negation L1 |

The reserved-test-item check ran for every cell. It blocked no item that wasn't already a catalog duplicate, because the 20 reserved items are themselves catalog exercises. The isolated PGlite test shows it blocking a reserved item and a renamed copy that aren't in the catalog. Repeated dry runs gave byte-identical plans.

## Mastery interaction

Level 1 attempts no longer count as mastery evidence (`mastery-v2`, adviser-approved as reported 2026-10-21; see `assessment-and-mastery-rules.md` Section 6.1). Level 1 template items are recovery practice. They are graded and they feed remediation.

Per-template answers and flags for review are in [template-review-sheet.md](template-review-sheet.md).
