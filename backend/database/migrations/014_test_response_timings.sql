BEGIN;
-- Per-question timing recorded in the browser during a pre-test or post-test (2026-11-25):
-- active visible time on the question (paused while the tab is hidden), time to the first
-- answer, and the number of answer changes. Optional and for research only: it never affects
-- scoring, validation or the response, and is never shown to students. position matches
-- test_responses.position (0-based).
CREATE TABLE test_response_timings (
  session_id UUID NOT NULL REFERENCES test_sessions(id),
  position INTEGER NOT NULL CHECK (position >= 0),
  active_ms INTEGER NOT NULL CHECK (active_ms BETWEEN 0 AND 86400000),
  first_answer_ms INTEGER CHECK (first_answer_ms IS NULL OR first_answer_ms BETWEEN 0 AND 86400000),
  answer_changes INTEGER NOT NULL CHECK (answer_changes BETWEEN 0 AND 10000),
  timing_version TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id, position)
);
COMMIT;
