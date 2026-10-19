BEGIN;
CREATE TABLE researcher_accounts (
 account_id UUID PRIMARY KEY REFERENCES students(id),
 granted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cta_instruments (
 id TEXT PRIMARY KEY,
 tasks JSONB NOT NULL CHECK(jsonb_typeof(tasks)='array' AND jsonb_array_length(tasks)=3),
 rubric_version TEXT NOT NULL,
 rubric_descriptors JSONB NOT NULL,
 review_reference TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cta_submissions (
 id UUID PRIMARY KEY,
 student_id UUID NOT NULL REFERENCES students(id),
 posttest_session_id UUID NOT NULL UNIQUE REFERENCES test_sessions(id),
 instrument_id TEXT NOT NULL REFERENCES cta_instruments(id),
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cta_responses (
 id UUID PRIMARY KEY,
 submission_id UUID NOT NULL REFERENCES cta_submissions(id),
 task_type SMALLINT NOT NULL CHECK(task_type BETWEEN 1 AND 3),
 response_text TEXT NOT NULL CHECK(length(trim(response_text))>0 AND length(response_text)<=20000),
 UNIQUE(submission_id,task_type)
);
CREATE TABLE cta_ratings (
 id UUID PRIMARY KEY,
 response_id UUID NOT NULL REFERENCES cta_responses(id),
 rater_id UUID NOT NULL REFERENCES students(id),
 logical_accuracy SMALLINT NOT NULL CHECK(logical_accuracy BETWEEN 1 AND 4),
 reasoning_explanation SMALLINT NOT NULL CHECK(reasoning_explanation BETWEEN 1 AND 4),
 connective_application SMALLINT NOT NULL CHECK(connective_application BETWEEN 1 AND 4),
 transfer_to_code_context SMALLINT NOT NULL CHECK(transfer_to_code_context BETWEEN 1 AND 4),
 evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
 rated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(response_id,rater_id)
);
COMMIT;
