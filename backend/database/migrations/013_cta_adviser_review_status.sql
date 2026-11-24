BEGIN;
-- Adopted study design (2026-11-24): the thesis adviser does the content review of the CTA.
-- 'adviser-approved' is accepted for research use exactly like 'expert-approved', which stays
-- valid for compatibility; 'pending-expert-review' remains the pilot status. No existing row
-- changes status here.
ALTER TABLE cta_instruments DROP CONSTRAINT cta_instruments_review_status_check;
ALTER TABLE cta_instruments ADD CONSTRAINT cta_instruments_review_status_check
  CHECK (review_status IN ('pending-expert-review', 'expert-approved', 'adviser-approved'));
ALTER TABLE cta_submissions DROP CONSTRAINT cta_submissions_instrument_review_status_check;
ALTER TABLE cta_submissions ADD CONSTRAINT cta_submissions_instrument_review_status_check
  CHECK (instrument_review_status IN ('pending-expert-review', 'expert-approved', 'adviser-approved'));
COMMIT;
