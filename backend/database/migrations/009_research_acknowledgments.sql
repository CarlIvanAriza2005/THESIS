BEGIN;

-- Existing accounts receive no inferred or backfilled consent. Each row retains
-- the exact information accepted, independent of subsequent document revisions.
CREATE TABLE research_acknowledgments (
    id UUID PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES students(id),
    document_version TEXT NOT NULL CHECK (length(document_version) BETWEEN 1 AND 120),
    document_hash TEXT NOT NULL CHECK (document_hash ~ '^[a-f0-9]{64}$'),
    document_snapshot JSONB NOT NULL CHECK (jsonb_typeof(document_snapshot) = 'object'),
    research_consent BOOLEAN NOT NULL CHECK (research_consent = true),
    privacy_acknowledged BOOLEAN NOT NULL CHECK (privacy_acknowledged = true),
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (student_id, document_hash)
);

COMMIT;
