-- This lifecycle table is introduced immediately before this migration and is empty on rollout.
-- The all-expiry index supports bounded tombstone deletion; the lease index includes stopping workers.
CREATE INDEX call_voice_sessions_retention ON call_voice_sessions(expires_at);
CREATE INDEX call_voice_sessions_live_lease ON call_voice_sessions(lease_until)
    WHERE observed_status <> 'stopped';
