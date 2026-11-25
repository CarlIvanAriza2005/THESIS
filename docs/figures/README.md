# Thesis figures: ERD and class diagrams

All figures here are generated from the real code (2026-11-25):
- Black and white on a white background, in Arial.
- PNGs are 2048 px wide; each `.dot` source sits next to its PNG.
- **Print rule:** printed 6.5 in wide, all text is 8 pt or larger and every figure is 8.5 in tall or less. `render.mjs` measures this from the rendered SVG and fails any figure that breaks it; a figure that cannot meet the rule is split, not shrunk.
- Generating them is read-only for the app.

## Figures

| PNG | What it shows | Printed at 6.5 in wide: height, smallest text |
|---|---|---|
| `erd-overview.png` | All 16 live tables, names only, in 4 dashed groups, with crow's-foot relationships | 7.04 in, 9.5 pt |
| `erd-accounts.png` | Accounts and consent: `students`, `admin_accounts`, `research_acknowledgments` | 4.59 in, 16.3 pt |
| `erd-practice.png` | Practice and remediation: `exercises`, `attempts`, `violation_records`, `student_connective_progress`, `feedback_request_logs` | 5.02 in, 10.1 pt |
| `erd-tests.png` | Tests: `test_sets`, `test_sessions`, `test_responses`, `test_response_timings`, `reserved_test_items` | 3.54 in, 9.5 pt |
| `erd-cta.png` | CTA: `cta_instruments`, `cta_choice_attempts`, `cta_choice_answers` | 3.87 in, 10.4 pt |
| `class-diagram-overview.png` | The 5 layers as UML packages with their classes (names only) and the dependencies | 6.50 in, 9.4 pt |
| `class-diagram-detail-1.png` | Appendix: API and services, with key methods | 4.44 in, 9.7 pt |
| `class-diagram-detail-2.png` | Appendix: AI (feedback explanations), with key methods | 4.99 in, 14.9 pt |
| `class-diagram-detail-3.png` | Appendix: Rule engine, Logic and CTA scoring, with key methods | 4.10 in, 9.2 pt |

The `erd-accounts.png` figure is small, so at full width its text is large. It can also be printed narrower (down to about 3.2 in) and still keep text at 8 pt or above.

## ERD notation

- **Box contents:** each box lists the primary key (PK, underlined), the foreign keys (FK) and the main columns.
  - Timestamps are shown only where meaningful. The full column lists are in `backend/database/migrations/`.
  - `attempts.submitted_response` holds the final answer and the step answers; there is no separate steps table.
- **Crow's foot**, read at each end of a line:
  - `||` exactly one, or `|o` zero or one (a nullable foreign key) on the referenced side;
  - `o<` zero or many, or `o|` zero or one (a unique foreign key) on the referencing side.
- **Tables from other groups:** in a group figure, a table from another group that a foreign key points to is a dashed name-only box, labelled with its group.
- **`reserved_test_items`** has no foreign key; it is matched to exercises by the reservation identity, which is noted inside its box.

## Class-diagram notation

- **Dependencies:** a dependency ("uses": an import or call in the code) is a dashed line with an open arrowhead.
- **Realization:** a class implementing an interface is shown by a dashed line with a hollow triangle (`OpenAIProvider` and `MockAIProvider` implement `AIProvider`).
- **Overview:** dependencies inside a package are drawn class to class. Between packages, one arrow per pair of packages stands for the class dependencies between them, which the detail figures draw one by one. For example, *API and services → Rule engine* stands for 5 class dependencies.
- **Stereotypes and file names:** each class shows its stereotype (or, for a plain module, its layer) and its source file. The generator imports every file and stops if a listed method does not exist.
- **Fallback:** `AIFeedbackService` falls back to the reviewed explanation (`ReviewedFeedback`, `config/reviewed-feedback.js`) when the AI output is unavailable or rejected.
- **AI is used only for feedback explanations** (author decision 2026-11-25). `AIExerciseService`, `generateExerciseVariant` and the AI exercise batch scripts were removed, so they are not drawn. The exercise validator (`validateExerciseCandidate`) stays in the code because template generation and the author seed script use it, but it is not part of the AI flow and is not drawn either.

## Tables left out

Of the 23 tables after all migrations, these 7 are not drawn:

| Table | Why |
|---|---|
| `schema_migrations` | Migration ledger (internal) |
| `researcher_accounts` | Legacy: the researcher role of the retired rater flow; nothing uses it |
| `cta_submissions` | Legacy open-response CTA, kept so older data stays readable |
| `cta_responses` | Legacy open-response CTA, kept so older data stays readable |
| `cta_ratings` | Legacy rater scores of the open-response CTA, kept for older data |
| `cta_scores` | Original legacy CTA score table, unchanged since migration 001 |
| `ai_generation_logs` | Historical: logs of the removed AI exercise generation (3 rows, 2026-09-19). Kept read-only; nothing writes to it any more (author decision 2026-11-25) |

## Table names compared with the manuscript

| Manuscript wording | Table in the schema |
|---|---|
| students / users | `students`; it holds every account, and admins are marked in `admin_accounts` |
| attempts (with steps) | `attempts`; the step answers are in `attempts.submitted_response` (no separate steps table) |
| violation records | `violation_records` |
| student connective progress | `student_connective_progress` |
| feedback request log | `feedback_request_logs` (plural) |
| AI generation log | `ai_generation_logs` (plural): historical only, since AI exercise generation was removed on 2026-11-25; not drawn |
| test sets, test sessions, test responses | `test_sets`, `test_sessions`, `test_responses` |
| test response timings | `test_response_timings` |
| reserved test items | `reserved_test_items` |
| CTA tables | `cta_instruments`, `cta_choice_attempts`, `cta_choice_answers` (ordered-choice CTA) |
| research acknowledgment | `research_acknowledgments` (plural) |

## Regenerating

From the repo root:

```
node docs/figures/generate-erd.mjs              # writes erd-*.dot from the migrated schema
node docs/figures/generate-class-diagram.mjs    # writes class-diagram-*.dot, checked against the code
node docs/figures/render.mjs docs/figures/*.dot --graphviz <dir of @hpcc-js/wasm-graphviz>
```

`render.mjs` lays out the graphs with Graphviz (the dot engine) compiled to WebAssembly, so no system install is needed.
- Install `@hpcc-js/wasm-graphviz@1.6.1` in any folder outside the repo with `npm install @hpcc-js/wasm-graphviz@1.6.1`, and pass that package's folder.
- It rasterizes with the frontend's Playwright (Microsoft Edge) and the installed Arial font.
- With Graphviz installed, `dot -Tsvg file.dot` renders the same sources.
