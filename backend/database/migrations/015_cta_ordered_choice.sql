BEGIN;
-- The CTA as ordered multiple choice, scored automatically (author decision 2026-11-25).
-- Instruments are versioned like test sets: a new version is published and the previous one is
-- retired (retired_at), never edited. 'author-reviewed' records an instrument reviewed by the
-- author with the adviser's review pending; it can be updated later (scripts/set-cta-review-status.js).
-- The open-response tables (cta_submissions, cta_responses, cta_ratings) are kept unchanged so
-- older data stays readable; the active flow no longer writes to them.
ALTER TABLE cta_instruments ADD COLUMN format TEXT NOT NULL DEFAULT 'open-response'
  CHECK (format IN ('open-response', 'ordered-choice'));
ALTER TABLE cta_instruments ADD COLUMN content JSONB;
ALTER TABLE cta_instruments ADD COLUMN retired_at TIMESTAMPTZ;
ALTER TABLE cta_instruments DROP CONSTRAINT cta_instruments_review_status_check;
ALTER TABLE cta_instruments ADD CONSTRAINT cta_instruments_review_status_check
  CHECK (review_status IN ('pending-expert-review', 'expert-approved', 'adviser-approved', 'author-reviewed'));

-- One attempt per student per submitted post-test. option_orders is the option order each
-- question was shown in to this student ({ questionId: [optionId, ...] }).
CREATE TABLE cta_choice_attempts (
  id UUID PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES students(id),
  posttest_session_id UUID NOT NULL UNIQUE REFERENCES test_sessions(id),
  instrument_id TEXT NOT NULL REFERENCES cta_instruments(id),
  instrument_review_status TEXT NOT NULL
    CHECK (instrument_review_status IN ('pending-expert-review', 'expert-approved', 'adviser-approved', 'author-reviewed')),
  option_orders JSONB NOT NULL CHECK (jsonb_typeof(option_orders) = 'object'),
  started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at TIMESTAMPTZ,
  raw_total SMALLINT CHECK (raw_total IS NULL OR raw_total BETWEEN 12 AND 48),
  task_totals JSONB
);
-- One locked answer per question, in order. level is the rubric level of the chosen option for
-- the question's criterion; displayed_position is where that option was shown (1-4).
CREATE TABLE cta_choice_answers (
  attempt_id UUID NOT NULL REFERENCES cta_choice_attempts(id),
  question_index SMALLINT NOT NULL CHECK (question_index BETWEEN 0 AND 11),
  question_id TEXT NOT NULL,
  task_type SMALLINT NOT NULL CHECK (task_type BETWEEN 1 AND 3),
  criterion TEXT NOT NULL,
  option_id TEXT NOT NULL,
  level SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 4),
  displayed_position SMALLINT NOT NULL CHECK (displayed_position BETWEEN 1 AND 4),
  seconds NUMERIC(8, 1) CHECK (seconds IS NULL OR seconds BETWEEN 0 AND 86400),
  answered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (attempt_id, question_id),
  UNIQUE (attempt_id, question_index)
);
COMMIT;
