BEGIN;
-- A retired set is hidden from the test catalog and cannot be newly started.
-- Existing sessions on it keep resuming and keep their results; nothing is deleted.
ALTER TABLE test_sets ADD COLUMN retired_at TIMESTAMPTZ;
COMMIT;
