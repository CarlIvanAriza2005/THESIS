BEGIN;
-- Separate from candidate validation logs: one row per authorized explanation
-- request, including failures, fallbacks, and requests with no violation.
CREATE TABLE feedback_request_logs (
  id UUID PRIMARY KEY,
  attempt_id UUID NOT NULL REFERENCES attempts(id),
  violation_identifier TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('pending','generated','fallback','unavailable','not-applicable')),
  provider TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT NOT NULL,
  fallback_version TEXT,
  explanation TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMPTZ,
  CHECK ((outcome = 'pending' AND completed_at IS NULL) OR
         (outcome <> 'pending' AND completed_at IS NOT NULL))
);
CREATE INDEX feedback_request_logs_attempt ON feedback_request_logs(attempt_id, requested_at DESC);
COMMIT;
