-- Renumbered from 20261110150957 (collided with upstream scheduled_action_parent).
-- Idempotent: live DBs already ran it under the old version.
-- This lifecycle table is introduced immediately before this migration and is empty on rollout.
-- The all-expiry index supports bounded tombstone deletion; the lease index includes stopping workers.
CREATE INDEX IF NOT EXISTS call_voice_sessions_retention ON call_voice_sessions(expires_at);
CREATE INDEX IF NOT EXISTS call_voice_sessions_live_lease ON call_voice_sessions(lease_until)
    WHERE observed_status <> 'stopped';
