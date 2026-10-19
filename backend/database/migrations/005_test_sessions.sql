BEGIN;
-- Test-only records never enter attempts or student_connective_progress.
CREATE TABLE test_sets (
  id TEXT PRIMARY KEY CHECK (length(id) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('pretest','posttest')),
  items JSONB NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE test_sessions (
  id UUID PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES students(id),
  test_set_id TEXT NOT NULL REFERENCES test_sets(id),
  kind TEXT NOT NULL CHECK (kind IN ('pretest','posttest')),
  items JSONB NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0),
  submitted_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(student_id,test_set_id)
);
CREATE UNIQUE INDEX one_active_test_per_student ON test_sessions(student_id) WHERE submitted_at IS NULL;
CREATE TABLE test_responses (
  session_id UUID NOT NULL REFERENCES test_sessions(id),
  position INTEGER NOT NULL CHECK (position >= 0),
  exercise_id UUID NOT NULL REFERENCES exercises(id),
  response JSONB NOT NULL,
  diagnostic JSONB NOT NULL,
  rule_version TEXT NOT NULL,
  PRIMARY KEY(session_id,position)
);
COMMIT;
