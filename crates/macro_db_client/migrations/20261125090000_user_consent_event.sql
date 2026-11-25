-- Append-only proof of each person's analytics consent decisions. Additive:
-- a new table that no deployed binary reads or writes.
SET LOCAL lock_timeout = '5s';

CREATE TABLE user_consent_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- No foreign key: the proof outlives the account until the retention ends.
    user_id text NOT NULL,
    purpose text NOT NULL CHECK (purpose IN ('statistik', 'heatmaps')),
    granted boolean NOT NULL,
    text_version text NOT NULL,
    app_version text NOT NULL,
    client text NOT NULL,
    source text NOT NULL CHECK (source IN ('registrierung', 'dialog', 'einstellungen')),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Latest decision per user and purpose, and the retention sweep.
CREATE INDEX user_consent_event_user_purpose_created_idx
    ON user_consent_event (user_id, purpose, created_at DESC);

CREATE FUNCTION user_consent_event_no_update() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'user_consent_event is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_consent_event_no_update
    BEFORE UPDATE ON user_consent_event
    FOR EACH ROW EXECUTE FUNCTION user_consent_event_no_update();
