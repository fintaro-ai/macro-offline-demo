-- Fast constant defaults preserve existing sessions until the new service changes an epoch.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5s';

ALTER TABLE auth_external_identities
    ADD COLUMN session_epoch bigint NOT NULL DEFAULT 0;
ALTER TABLE auth_session_families
    ADD COLUMN identity_epoch bigint NOT NULL DEFAULT 0;

-- A pre-epoch binary may still attempt a rotation during rollback. Reject its
-- insert before it can mint a token for a family invalidated by the new writer.
-- The shared identity-row lock serializes the insert with an epoch change.
CREATE FUNCTION auth_require_current_identity_epoch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM i.issuer
    FROM public.auth_session_families f
    JOIN public.auth_external_identities i
      ON i.issuer = f.issuer AND i.subject = f.subject
     AND i.user_id = f.user_id AND i.profile_id = f.profile_id
    WHERE f.id = NEW.family_id AND i.status = 'active'
      AND i.session_epoch = f.identity_epoch
    FOR SHARE OF i;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'session identity is not current' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER auth_refresh_identity_epoch
BEFORE INSERT ON auth_refresh_tokens
FOR EACH ROW EXECUTE FUNCTION auth_require_current_identity_epoch();
