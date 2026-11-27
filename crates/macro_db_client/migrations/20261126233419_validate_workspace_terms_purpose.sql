SET LOCAL lock_timeout = '5s';

ALTER TABLE user_consent_event
    VALIDATE CONSTRAINT user_consent_event_purpose_check;
