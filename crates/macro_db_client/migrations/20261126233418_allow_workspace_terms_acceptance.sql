SET LOCAL lock_timeout = '5s';

ALTER TABLE user_consent_event
    DROP CONSTRAINT user_consent_event_purpose_check,
    ADD CONSTRAINT user_consent_event_purpose_check CHECK (
        purpose IN ('statistik', 'heatmaps', 'widerspruch')
        OR (purpose = 'nutzungsbedingungen' AND granted AND source IN ('dialog', 'registrierung'))
    ) NOT VALID;
