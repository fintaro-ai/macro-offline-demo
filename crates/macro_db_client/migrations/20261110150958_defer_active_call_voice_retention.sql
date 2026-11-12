-- This lifecycle table is introduced by this change and is empty during rollout.
-- Separate retention scheduling from generation expiry: an active call must retain its control version.
SET LOCAL lock_timeout = '2s';
ALTER TABLE call_voice_sessions ADD COLUMN prune_after TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE INDEX call_voice_sessions_prune_due ON call_voice_sessions(prune_after, call_id);
