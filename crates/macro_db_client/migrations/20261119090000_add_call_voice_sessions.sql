-- Renumbered from 20261110150956 (collided with upstream scheduled_action_parent).
-- Idempotent: live DBs already ran it under the old version.
-- Kept independently of calls: an archived room can be recreated by an old RTC token.
-- Removed rows are bounded tombstones; cleanup only after expiry plus the six-hour token TTL.
CREATE TABLE IF NOT EXISTS call_voice_sessions (
    call_id UUID PRIMARY KEY,
    generation UUID NOT NULL,
    desired_status TEXT NOT NULL CHECK (desired_status IN ('running', 'paused', 'removed')),
    muted BOOLEAN NOT NULL DEFAULT false,
    bot_id UUID NOT NULL,
    dispatch_id TEXT,
    worker_id UUID,
    lease_until TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    control_version BIGINT NOT NULL DEFAULT 1,
    observed_version BIGINT NOT NULL DEFAULT 0,
    observed_status TEXT NOT NULL DEFAULT 'connecting'
        CHECK (observed_status IN ('connecting', 'listening', 'speaking', 'paused', 'stopped', 'error')),
    failure TEXT CHECK (failure IN ('startup_timeout', 'worker_lost', 'provider_error', 'expired', 'no_humans', 'dispatch_error')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS call_voice_sessions_active_expiry ON call_voice_sessions(expires_at)
    WHERE desired_status <> 'removed';
