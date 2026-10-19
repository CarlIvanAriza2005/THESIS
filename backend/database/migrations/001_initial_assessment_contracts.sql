-- DRAFT / NOT APPLIED. Proposed dialect: PostgreSQL; database choice is unconfirmed.
-- All table/column names, SQL types, keys, nullability, status labels and storage
-- conventions are proposed engineering choices, not verbatim thesis definitions.
-- See docs/api-contracts.md for field provenance and application-level invariants.
-- No difficulty, remediation mapping, or mastery-policy columns are included.
-- IDs are application-supplied UUIDs; this migration needs no UUID extension.
BEGIN;

CREATE TABLE students (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One immutable exercise revision per row; new revisions receive new IDs.
-- Only reviewed or rule-validated exercises belong here, never AI candidates.
CREATE TABLE exercises (
    id UUID PRIMARY KEY,
    version TEXT NOT NULL CHECK (length(version) > 0),
    formula TEXT NOT NULL CHECK (length(formula) > 0),
    variable_assignment JSONB NOT NULL CHECK (jsonb_typeof(variable_assignment) = 'object'),
    correct_value BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE attempts (
    id UUID PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES students(id),
    exercise_id UUID NOT NULL REFERENCES exercises(id),
    submitted_response JSONB NOT NULL CHECK (jsonb_typeof(submitted_response) = 'object'),
    response_status TEXT NOT NULL CHECK (response_status IN ('evaluated', 'missing', 'unparseable')),
    correct_value BOOLEAN,
    is_correct BOOLEAN,
    rule_version TEXT NOT NULL CHECK (length(rule_version) > 0),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (response_status = 'evaluated' AND correct_value IS NOT NULL AND is_correct IS NOT NULL)
        OR (response_status IN ('missing', 'unparseable') AND correct_value IS NULL AND is_correct IS NULL)
    )
);

CREATE TABLE violation_records (
    id UUID PRIMARY KEY,
    attempt_id UUID NOT NULL REFERENCES attempts(id),
    violation_identifier TEXT NOT NULL CHECK (violation_identifier IN (
        'NEG_TRUE_NOT_INVERTED', 'NEG_FALSE_NOT_INVERTED',
        'AND_ALL_TRUE_REJECTED', 'AND_FALSE_OPERAND_ACCEPTED',
        'OR_TRUE_OPERAND_REJECTED', 'OR_ALL_FALSE_ACCEPTED',
        'IMP_COUNTEREXAMPLE_ACCEPTED', 'IMP_TRUE_CASE_REJECTED',
        'IFF_MATCH_REJECTED', 'IFF_MISMATCH_ACCEPTED'
    )),
    evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Sanitized candidate/feedback artifacts only; no secrets or raw provider dump.
CREATE TABLE ai_generation_logs (
    id UUID PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('exercise', 'feedback')),
    attempt_id UUID REFERENCES attempts(id),
    exercise_id UUID REFERENCES exercises(id),
    prompt_version TEXT NOT NULL CHECK (length(prompt_version) > 0),
    payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    validation_status TEXT NOT NULL CHECK (validation_status IN ('pending', 'passed', 'failed')),
    validation_rule_version TEXT,
    validation_evidence JSONB CHECK (jsonb_typeof(validation_evidence) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (kind <> 'feedback' OR attempt_id IS NOT NULL),
    CHECK (kind <> 'exercise' OR attempt_id IS NULL),
    CHECK (
        (validation_status = 'pending' AND validation_rule_version IS NULL AND validation_evidence IS NULL)
        OR (validation_status IN ('passed', 'failed')
            AND validation_rule_version IS NOT NULL AND length(validation_rule_version) > 0
            AND validation_evidence IS NOT NULL)
    ),
    CHECK (kind <> 'exercise' OR
        (validation_status = 'passed' AND exercise_id IS NOT NULL) OR
        (validation_status IN ('pending', 'failed') AND exercise_id IS NULL))
);

-- Assessment/task references are opaque instrument identifiers, not invented task types.
-- Assessor reference remains opaque until the staff identity model is specified.
CREATE TABLE cta_scores (
    id UUID PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES students(id),
    assessment_reference TEXT NOT NULL CHECK (length(assessment_reference) > 0),
    task_reference TEXT NOT NULL CHECK (length(task_reference) > 0),
    rubric_version TEXT NOT NULL CHECK (length(rubric_version) > 0),
    assessor_reference TEXT NOT NULL CHECK (length(assessor_reference) > 0),
    evidence TEXT NOT NULL CHECK (length(evidence) > 0),
    logical_accuracy SMALLINT NOT NULL CHECK (logical_accuracy BETWEEN 1 AND 4),
    reasoning_explanation SMALLINT NOT NULL CHECK (reasoning_explanation BETWEEN 1 AND 4),
    connective_application SMALLINT NOT NULL CHECK (connective_application BETWEEN 1 AND 4),
    transfer_to_code_context SMALLINT NOT NULL CHECK (transfer_to_code_context BETWEEN 1 AND 4),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, assessment_reference, task_reference)
);

COMMIT;
