-- Authorized JWT/bcrypt persistence. Existing students may have no credentials;
-- they cannot log in until explicitly provisioned. No default password is assigned.
BEGIN;
ALTER TABLE students ADD COLUMN email TEXT UNIQUE;
ALTER TABLE students ADD COLUMN password_hash TEXT;
ALTER TABLE students ADD CONSTRAINT student_credentials_paired CHECK (
    (email IS NULL AND password_hash IS NULL) OR
    (email IS NOT NULL AND password_hash IS NOT NULL
      AND email = lower(email) AND length(email) BETWEEN 3 AND 254
      AND length(password_hash) = 60)
);
CREATE INDEX attempts_student_id_idx ON attempts(student_id);
CREATE INDEX violation_records_attempt_id_idx ON violation_records(attempt_id);
COMMIT;
