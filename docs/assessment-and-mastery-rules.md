# Assessment and Mastery Rules

Project: Rule-based Adaptive Remediation System for Propositional Logic and Critical Thinking Skills

Status: Author/adviser-authorized operational policies in Sections 4-6 are RESOLVED. Remaining instrument and delivery details are separate.

## 1. Scope and sources

This document specifies the assessment boundary, proposed violation identifiers, and the information required to finalize remediation, difficulty, mastery, and critical-thinking assessment.

Available thesis evidence: the supplied Sections 3.6.1–3.6.5 and 3.7.1–3.7.2, plus the user's clarification of the CTA rubric in Section 3.8.3. The user also confirmed that operational difficulty bands, violation-to-pathway mappings, and a system-specific mastery cutoff are absent from the thesis. These are design decisions, not requests to locate missing passages. The workspace contained no thesis files when this draft was prepared; the full thesis has not been independently reviewed here.

Status labels:

- **Established:** explicitly described in the supplied thesis excerpt or current user instructions.
- **Proposed:** a specification convention or diagnostic definition for review, not an existing thesis policy.
- **Pending:** requires the author's criteria; no default value or mapping is assumed.

## 2. Assessment authority and evidence

**Established:** The Diagnostic Module parses responses, detects error patterns, and identifies violations. The Rule-Based Inference Engine makes deterministic diagnostic, remediation, and mastery decisions. AI generates explanations and candidate exercises; generated exercises must pass rule-engine validation before storage and delivery.

**Proposed diagnostic evidence requirements:**

- Evaluate against the exercise formula, variable assignment, and independently computed correct result.
- A connective violation requires an observed response for that connective operation with known operand values. A single-connective exercise supplies this evidence directly; a compound exercise may require intermediate responses.
- A wrong final answer to a compound formula does not, by itself, identify which internal connective the student misunderstood. Record the incorrect answer without asserting an unsupported specific misconception.
- Distinguish an observed truth-value error from a persistent misconception. Repetition criteria for a misconception remain pending.
- Missing, malformed, or unparseable responses are response-status issues, not evidence of a connective misconception. Their scoring and retry treatment remain pending.
- When intermediate responses are available, distinguish a newly incorrect operation from a downstream result caused by an earlier error. Attribution and multiple-violation priority rules remain pending.

## 3. Proposed violation identifiers

These identifiers describe observable truth-table mismatches. They do not establish why a student made the error. The definitions use classical two-valued propositional logic, inclusive disjunction, and material implication; confirm these conventions against the complete thesis.

Here, T means true, F means false, and p and q represent the values of the immediate operands, which may themselves be subformulas. “Response” means the student's value for the operation being assessed.

| Proposed identifier | Connective | Detection condition | Correct result |
| --- | --- | --- | --- |
| NEG_TRUE_NOT_INVERTED | Negation, ¬p | p = T and response = T | F |
| NEG_FALSE_NOT_INVERTED | Negation, ¬p | p = F and response = F | T |
| AND_ALL_TRUE_REJECTED | Conjunction, p ∧ q | Both operands T and response = F | T |
| AND_FALSE_OPERAND_ACCEPTED | Conjunction, p ∧ q | At least one operand F and response = T | F |
| OR_TRUE_OPERAND_REJECTED | Disjunction, p ∨ q | At least one operand T and response = F | T |
| OR_ALL_FALSE_ACCEPTED | Disjunction, p ∨ q | Both operands F and response = T | F |
| IMP_COUNTEREXAMPLE_ACCEPTED | Implication, p → q | p = T, q = F, and response = T | F |
| IMP_TRUE_CASE_REJECTED | Implication, p → q | Operands TT, FT, or FF and response = F | T |
| IFF_MATCH_REJECTED | Biconditional, p ↔ q | Operand values equal and response = F | T |
| IFF_MISMATCH_ACCEPTED | Biconditional, p ↔ q | Operand values differ and response = T | F |

Retain the exact operand pair with each diagnostic result. For example, rejecting TT for disjunction is compatible with exclusive-or confusion, but one response does not establish that misconception. Reversing implication, ignoring parentheses, and operator-precedence errors likewise require discriminating evidence; they are not automatically inferred from the identifiers above.

Pending: whether the thesis requires finer-grained identifiers, precedence/scope violations, truth-table row-level scoring, or explicit misconception categories.

## 4. IF–THEN rules and remediation pathways

### 4.1 Established orchestration rules

| IF | THEN | Unresolved detail |
| --- | --- | --- |
| An incorrect response has a supported rule violation | Pass the violation to deterministic remediation rules; request an AI explanation grounded in that violation | Exact pathway and explanation context |
| An exercise is to be assigned and a suitable validated AI variant exists for the required connective and difficulty | Select a validated variant for delivery | Selection, reuse, and exposure policy |
| No suitable validated variant exists | Request an AI candidate, validate it through the rule engine, then store and deliver it only if valid | Failure handling and generation limits |

AI explanation wording must not change the authoritative correctness result or chosen remediation pathway. An invalid generated exercise is ineligible for delivery; retry and fallback policies require definition.

### 4.2 Violation-to-pathway policy - RESOLVED

Author/adviser-authorized: all supported violations use a uniform pathway for the exercise's pre-assigned target connective. Request an AI explanation and assign 2-3 same-difficulty practice exercises. Three consecutive failures drop one level, with a Level 1 floor; a correct retry advances the pathway without implying a difficulty promotion.

The pure rule takes a failure count including the current failure and returns the authorized practice-count range. Unscored responses, unsupported diagnoses, and correct non-retries do not trigger this violation pathway. Exercise selection and failure-counter lifecycle belong to orchestration, not these pure rules.

### 4.3 Remediation profiles - APPROVED

Implemented 2026-10-19 as `profile-v1`. The thresholds in `policy-constants.js` were approved by the adviser, as reported by the author on 2026-10-21. They are policy decisions, not empirically validated values.

When Section 4.2 selects a violation pathway (`assign-practice` or `drop-difficulty`), `selectRemediationProfile` adds `remediation.profile`. The rule checks these conditions in order:

| IF | THEN profile |
| --- | --- |
| A violation identifier in the current attempt appears in at least 3 of the student's latest 5 scored attempts for the same pre-assigned target connective (including the current attempt; each attempt counts once per identifier) | `persistent-misconception` |
| Otherwise, an earlier adaptive snapshot for this student and target recorded `mastered` | `targeted-refresher` |
| Otherwise | `introductory` |

The profile is `null` for every other action. Each profile records its evidence: window size, per-identifier occurrence counts, prior-mastery flag, and repeated identifiers. Profiles label evidence only. They do not change the Section 4.2 pathway, difficulty, practice count, failure counter, or Section 6 mastery. Persistence reuses the same latest-five scored window as mastery and is scoped by authenticated owner and target connective. The AI explanation prompt (feedback-prompt-v4) does not receive the profile yet.

### 4.4 Misconception episodes (remediation-v2) - THRESHOLDS APPROVED, FALLBACK AND TITLES PENDING

The resolve and relapse thresholds and the five remediation-proposed templates are adviser-approved, as reported by the author on 2026-11-23. The level fallback and the ten Study Plan titles are still pending.

Implemented 2026-10-21 behind `STUDY_PLAN` (default off; not enabled for the evaluation). An episode per misconception type opens when §4.3 marks it persistent. It resolves after 3 consecutive attempts that answer a step exposing that misconception correctly, and is flagged for support after 2 relapses. Focused practice uses discriminating items at the current level, else the nearest level above. It changes no grading, difficulty, mastery, profile, or targeting rule. Details: [remediation-v2.md](remediation-v2.md).

## 5. Difficulty policy - RESOLVED

**Author/adviser-authorized corrected design:** Score each dimension independently and take the maximum band. A = Level 1, B = Level 2, C = Level 3. All boundaries are inclusive.

| Dimension | Band A / Level 1 | Band B / Level 2 | Band C / Level 3 |
| --- | --- | --- | --- |
| Connective occurrences | 1 | 2-3 | 4 or more |
| Distinct variables | 1 | 2 | 3 or more |

**Overall difficulty = max(connective band, variable band).** Count each negation or binary connective occurrence once; repeated variable names count only once toward distinct variables. For total classification of valid ASTs, a bare variable with zero connectives uses the minimum connective band and is Level 1.

Nested parentheses are **dropped entirely**, not deferred, as a difficulty signal. Parenthesis metadata and AST depth do not affect classification. Every valid AST returns a definite level; invalid/cyclic ASTs raise input errors. No unresolved classification remains.

Boundary examples: 1 connective/2 variables -> Level 2; 2 or 3 connectives/1 variable -> Level 2; 4 connectives/1 or 2 variables -> Level 3; 2 or 3 connectives/3 variables -> Level 3; 3 connectives/4 variables -> Level 3. Independent scoring eliminates the former gaps and overlaps.

Compound attempts use the exercise's pre-assigned target connective, not the formula root or violated operation. Generated and reviewed exercises use the same classification policy; model-provided difficulty is not authoritative. Implementation: `backend/src/domain/rule-engine/difficulty-classifier.js`; named boundaries: `backend/src/config/policy-constants.js`.

## 6. Mastery policy - RESOLVED

**Author/adviser-authorized:** Mastery requires at least 80% accuracy over the most recent five scored attempts per pre-assigned target connective: at least four correct out of five. Fewer than five scored attempts return not-mastered with an insufficient-evidence flag. These are project operational decisions, not thresholds attributed to an external source.

The pure rule accepts one connective's history oldest to newest, excludes null (unscored) correctness, and selects the latest five Boolean scores. It recalculates the current window rather than permanently retaining mastery. The neighboring possible accuracies around 80% are 60% and 100%. Compound attribution uses the exercise's pre-assigned target. Practice completion and a correct retry alone do not establish mastery; CTA remains separate.

`MASTERY_THRESHOLD = 0.80` and `MASTERY_EVIDENCE_WINDOW = 5` are named constants. The caller supplies scored history; eligibility of assisted answers and attempt categories is not inferred by the pure rule.

### 6.1 Level 1 excluded from mastery evidence - APPROVED

Approved by the author 2026-10-19 (`mastery-v2`) and by the adviser, as reported by the author on 2026-10-21. Level 1 is a recovery and foundational level. Only scored attempts on Level 2 or 3 exercises (`MASTERY_MIN_DIFFICULTY = 2`, using the exercise's classified level) count as mastery evidence. The 80% rule above is unchanged: mastery requires at least 4 correct among the latest 5 eligible scored attempts, and fewer than 5 eligible attempts returns not-mastered with `sufficientEvidence: false`.

Level 1 attempts are still graded, stored with `difficulty_level = 1`, counted in the consecutive-failure rule, and included in the Section 4.3 remediation-profile history. Mastery snapshots now include `version: 'mastery-v2'`. Snapshots saved before this change have no version field and were calculated with Level 1 attempts included; analysis should keep the two apart. Reason for the change: Level 1 allows only one structure per connective, and the Level 1 implication (`p→p`) and biconditional (`p↔p`) items are always True, so Level 1 alone isn't adequate mastery evidence.

## 7. Critical-thinking assessment alongside logic accuracy

### 7.1 Framework reference

Paul and Elder distinguish intellectual standards including clarity, accuracy, precision, relevance, depth, breadth, and logic. Accuracy concerns whether claims are true; logic concerns whether reasoning fits together coherently. See Linda Elder and Richard Paul, [Universal Intellectual Standards](https://www.criticalthinking.org/pages/universal.intellectual-standard/527), Foundation for Critical Thinking, accessed 2026-09-19.

This reference supports the conceptual framework. The authoritative project rubric is the CTA in thesis Section 3.8.3, adapted from Paul and Elder (2008), as confirmed by the user. **Logical Accuracy is one of its four existing criteria**, not an additional or invented criterion. The general framework reference above does not replace the thesis's 2008 citation or its adapted rubric.

### 7.2 Assessment specification

**Established — thesis Section 3.8.3, supplied by the user:** The Critical Thinking Assessment (CTA) uses these four criteria, each scored 1–4:

| CTA criterion | Score per task | Share of maximum task score |
| --- | --- | --- |
| Logical Accuracy | 1–4 | 25% |
| Reasoning Explanation | 1–4 | 25% |
| Connective Application | 1–4 | 25% |
| Transfer to Code Context | 1–4 | 25% |

The four criterion scores sum to a maximum of **16 points per task**. Across the **three task types**, the maximum is **48 points**. Convert the total to a percentage as **CTA percentage = (total points / 48) × 100**. No additional criterion weighting or minimum-score rescaling is specified.

| CTA percentage band, as supplied | Interpretation |
| --- | --- |
| 85–100% | High Transfer |
| 70–84% | Moderate |
| 55–69% | Partial |
| Below 55% | Minimal |

The criteria, 1–4 scale, equal contribution, totals, and interpretation bands are resolved. These CTA transfer bands are not connective mastery thresholds.

The supplied clarification does not include the names/instructions of the three task types, criterion-level descriptors for scores 1–4, or assessor procedure. These details should be transcribed from the assessment instrument when available, rather than invented. Likewise, fractional percentages require the instrument's rounding/boundary convention: for example, 40/48 yields approximately 83.33%. This draft preserves the stated bands without silently choosing how a value between 84% and 85% would be classified. Missing or unscorable task handling is not specified here.

Proposed assessment boundary: retain deterministic logic results alongside the four criterion-level CTA ratings and aggregate CTA percentage. Objective exercise correctness and the CTA Logical Accuracy rating are related evidence, but no automatic conversion from truth-value correctness to a 1–4 rating is specified. A correct truth value alone does not establish reasoning quality or transfer to code. Any effect of CTA results on runtime connective mastery remains a separate unresolved policy decision.

Do not assign the LLM grading or mastery authority; that would exceed the supplied architecture's communicative and generative role. Any scoring procedure for student explanations must follow the CTA instrument and its assessor protocol.

**Established distinction:** AOQS measures expert ratings of AI outputs using clarity, accuracy, relevance, and variety. Those four criteria must not be reused as the student's critical-thinking rubric without thesis evidence. Adaptability Score and Cronbach's alpha are research evaluation measures, not specified mastery thresholds.

## 8. Research traceability

Proposed assessment records should retain the exercise and version, target connective, difficulty and classification measures, student response, attempt order, assistance/retry status, correct evaluation, supported violation identifiers and evidence, applied rule version, remediation decision, and mastery state before and after assessment.

Critical-thinking ratings should retain the rubric version, criterion, evidence, assessor, and rating. AI generation records should identify the related assessment or exercise and validation outcome without replacing deterministic assessment records.

## 9. Questions required to finalize this specification

1. **CTA rubric resolved:** Section 3.8.3 supplies the four criteria, scale, totals, and transfer bands recorded above. When preparing assessment delivery, transcribe the instrument's task types, scoring anchors, assessor procedure, and percentage handling. Do not reopen the confirmed rubric as an unspecified design choice.
2. **Difficulty RESOLVED:** Independent bands and max combination are in Section 5; parentheses are not a signal.
3. **Mastery RESOLVED:** At least 80% over the latest five scored attempts per target connective (Section 6).
4. **Remediation RESOLVED:** Uniform explanation/practice pathway, three-failure drop, and correct-retry advance (Section 4.2).
5. **Diagnostic conventions for review:** Confirm classical two-valued semantics, inclusive disjunction, material implication, the proposed identifier vocabulary, and the student response detail available for diagnosis.

The resolved operational policies above are executable. Remaining research-instrument and orchestration details must not be silently inferred.
