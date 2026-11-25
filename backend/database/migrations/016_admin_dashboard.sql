BEGIN;
-- Read-only admin dashboard (author decision 2026-11-25). An admin is an existing account
-- (students row with email and password hash) listed here; the role is checked on every admin
-- API call, so removing the row revokes access at once. Admin accounts never use the student
-- flow and are excluded from every export and statistic. Created by scripts/create-admin.js.
CREATE TABLE admin_accounts (
  account_id UUID PRIMARY KEY REFERENCES students(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- The participant code printed on the slip (Student1 .. Student35), recorded by
-- scripts/create-participants.js. The dashboard shows codes only, never names or emails.
ALTER TABLE students ADD COLUMN participant_code TEXT UNIQUE
  CHECK (participant_code IS NULL OR participant_code ~ '^[A-Za-z0-9._-]{1,40}$');
COMMIT;
