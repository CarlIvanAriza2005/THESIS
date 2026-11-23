BEGIN;
-- A retired exercise is withdrawn from practice: it is not listed, cannot be opened, and
-- new attempts are refused. The row and every attempt on it stay, so history, exports
-- and reports still resolve it. Mirrors test_sets.retired_at (migration 011); the reason
-- is required so every retirement is explained.
ALTER TABLE exercises ADD COLUMN retired_at TIMESTAMPTZ;
ALTER TABLE exercises ADD COLUMN retired_reason TEXT;
ALTER TABLE exercises ADD CONSTRAINT exercises_retirement_explained
  CHECK ((retired_at IS NULL AND retired_reason IS NULL)
      OR (retired_at IS NOT NULL AND retired_reason IS NOT NULL AND length(retired_reason) > 0));
COMMIT;
