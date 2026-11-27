-- no-transaction
-- The old purpose CHECK prevents terms rows until the next migration.
-- If interrupted, drop the invalid index before retrying this migration.
CREATE UNIQUE INDEX CONCURRENTLY user_consent_event_terms_version_idx
    ON user_consent_event (user_id, text_version)
    WHERE purpose = 'nutzungsbedingungen';
