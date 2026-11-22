BEGIN;
-- Optional profile details. Existing accounts keep NULL; nothing is backfilled.
ALTER TABLE students ADD COLUMN full_name TEXT
  CHECK (full_name IS NULL OR length(btrim(full_name)) BETWEEN 1 AND 100);
ALTER TABLE students ADD COLUMN school_section TEXT
  CHECK (school_section IS NULL OR length(btrim(school_section)) BETWEEN 1 AND 100);
-- A student's rating of an explanation that was actually delivered. Latest rating wins.
ALTER TABLE feedback_request_logs ADD COLUMN helpfulness TEXT
  CHECK (helpfulness IS NULL OR helpfulness IN ('helpful', 'not-helpful'));
ALTER TABLE feedback_request_logs ADD COLUMN rated_at TIMESTAMPTZ;
COMMIT;
