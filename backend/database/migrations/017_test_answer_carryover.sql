BEGIN;
-- Carry-over to a newer test version (author decision 2026-11-29, adviser-approved). A student who
-- submitted a kind of test on an earlier version (e.g. pretest-v5, 15 items) and starts the newer
-- version of that kind (pretest-v6, 20 items) keeps the answers to the questions the two versions
-- share (same exercise) and answers only the new ones.
-- carried: the shared questions, fixed when the session starts:
--   [{"position": 0, "fromSessionId": "<uuid>", "fromPosition": 0}, ...]; NULL when nothing carries.
ALTER TABLE test_sessions ADD COLUMN carried JSONB
  CHECK (carried IS NULL OR jsonb_typeof(carried) = 'array');
-- carried_from_session: on a response copied unchanged (answer, diagnostic, rule version) from that
-- earlier session at submit; NULL for an answer given in this session. Exported so the methods can
-- report which answers came from the earlier sitting.
ALTER TABLE test_responses ADD COLUMN carried_from_session UUID REFERENCES test_sessions(id);
COMMIT;
