-- Additive authentication state. No existing profile, account or billing row changes.
-- New-table foreign keys briefly lock the existing account/profile tables.
SET LOCAL lock_timeout = '5s';

CREATE TABLE auth_external_identities (
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL CHECK (subject <> ''),
    user_id UUID REFERENCES macro_user(id) ON DELETE CASCADE,
    profile_id TEXT REFERENCES "User"(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('prepared','verified','active','excluded')),
    mapping_version BIGINT NOT NULL DEFAULT 1 CHECK (mapping_version > 0),
    verified_at TIMESTAMPTZ,
    last_authenticated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (issuer,subject),
    UNIQUE (issuer,profile_id),
    CHECK (status = 'excluded' OR (user_id IS NOT NULL AND profile_id IS NOT NULL))
);

CREATE INDEX auth_external_identities_user ON auth_external_identities(user_id);
CREATE INDEX auth_external_identities_profile ON auth_external_identities(profile_id);

CREATE TABLE auth_session_families (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES macro_user(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL,
    generation BIGINT NOT NULL DEFAULT 0 CHECK (generation >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (issuer,subject) REFERENCES auth_external_identities(issuer,subject) ON DELETE CASCADE
);
CREATE INDEX auth_session_families_user ON auth_session_families(user_id);
CREATE INDEX auth_session_families_identity ON auth_session_families(issuer,subject);
CREATE INDEX auth_session_families_profile ON auth_session_families(profile_id);
CREATE INDEX auth_session_families_expiry ON auth_session_families(expires_at);

-- Retain every generation until its family's absolute deadline. Deleting consumed
-- hashes earlier would disable reuse detection for old stolen tokens.
CREATE TABLE auth_refresh_tokens (
    refresh_hash TEXT PRIMARY KEY CHECK (refresh_hash ~ '^[0-9a-f]{64}$'),
    family_id UUID NOT NULL REFERENCES auth_session_families(id) ON DELETE CASCADE,
    generation BIGINT NOT NULL CHECK (generation >= 0),
    UNIQUE (family_id,generation)
);

-- Nonce and PKCE verifier are server-side ephemeral protocol state, never IdP
-- credentials. Only state/browser SHA-256 hashes are persisted. A callback deletes
-- its row before checking browser binding/expiry, including a denied callback.
CREATE TABLE auth_oidc_transactions (
    state_hash TEXT PRIMARY KEY CHECK (state_hash ~ '^[0-9a-f]{64}$'),
    browser_hash TEXT NOT NULL CHECK (browser_hash ~ '^[0-9a-f]{64}$'),
    nonce TEXT NOT NULL,
    pkce_verifier TEXT NOT NULL,
    return_url TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX auth_oidc_transactions_expiry ON auth_oidc_transactions(expires_at);
