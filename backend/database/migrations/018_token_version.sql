BEGIN;
-- Session revocation (author decision 2026-11-30). Sign-in tokens have no expiry (2026-11-26), so
-- each account carries a token version: every token records the version it was issued at, and a
-- token whose version is not the account's current one is refused. Changing the password or
-- "Sign out of all devices" adds 1, which signs out every earlier token at once.
-- Tokens issued before this migration carry no version and count as version 0.
ALTER TABLE students ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0 CHECK (token_version >= 0);
COMMIT;
