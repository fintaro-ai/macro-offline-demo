-- The consent bar replaces the sign-up box and the dialog, and the objection to
-- the server-side count becomes its own switch. Widens two CHECKs on a table
-- no deployed binary reads yet; the old values stay allowed for stored rows.
SET LOCAL lock_timeout = '5s';

ALTER TABLE user_consent_event
    DROP CONSTRAINT user_consent_event_purpose_check,
    DROP CONSTRAINT user_consent_event_source_check,
    ADD CONSTRAINT user_consent_event_purpose_check
        CHECK (purpose IN ('statistik', 'heatmaps', 'widerspruch')),
    ADD CONSTRAINT user_consent_event_source_check
        CHECK (source IN ('registrierung', 'dialog', 'leiste', 'einstellungen', 'email'));
