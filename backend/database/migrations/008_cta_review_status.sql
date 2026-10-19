BEGIN;
ALTER TABLE cta_instruments ADD COLUMN review_status TEXT NOT NULL DEFAULT 'pending-expert-review'
 CHECK(review_status IN ('pending-expert-review','expert-approved'));
ALTER TABLE cta_instruments ADD COLUMN pilot_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cta_submissions ADD COLUMN instrument_review_status TEXT NOT NULL DEFAULT 'pending-expert-review'
 CHECK(instrument_review_status IN ('pending-expert-review','expert-approved'));
COMMIT;
