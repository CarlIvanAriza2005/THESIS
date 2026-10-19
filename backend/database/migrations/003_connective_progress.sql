BEGIN;
-- Existing exercises require an explicit author-assigned target before new
-- submissions. Never infer a compound target from its root or violations.
ALTER TABLE exercises ADD COLUMN target_connective TEXT CHECK (target_connective IN
  ('negation','conjunction','disjunction','implication','biconditional'));
ALTER TABLE exercises ADD COLUMN difficulty_level SMALLINT CHECK (difficulty_level BETWEEN 1 AND 3);
CREATE TABLE student_connective_progress (
  student_id UUID NOT NULL REFERENCES students(id),
  connective_type TEXT NOT NULL CHECK (connective_type IN
    ('negation','conjunction','disjunction','implication','biconditional')),
  current_difficulty SMALLINT NOT NULL CHECK (current_difficulty BETWEEN 1 AND 3),
  consecutive_failures INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  mastery_status TEXT NOT NULL DEFAULT 'not-mastered' CHECK (mastery_status IN ('mastered','not-mastered')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, connective_type)
);
ALTER TABLE attempts ADD COLUMN target_connective TEXT CHECK (target_connective IN
  ('negation','conjunction','disjunction','implication','biconditional'));
ALTER TABLE attempts ADD COLUMN difficulty_level SMALLINT CHECK (difficulty_level BETWEEN 1 AND 3);
ALTER TABLE attempts ADD COLUMN assessment_sequence BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE attempts ADD COLUMN adaptive_result JSONB CHECK (jsonb_typeof(adaptive_result) = 'object');
CREATE INDEX attempts_connective_window ON attempts (student_id, target_connective, assessment_sequence DESC)
  WHERE is_correct IS NOT NULL;
COMMIT;
