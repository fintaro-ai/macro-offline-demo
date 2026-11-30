SET LOCAL lock_timeout = '2s';

-- Triggers are now active. If a legacy writer or archival creates the phase
-- before this backfill writes it, keep that newer row.
-- Key-share the durable call while inserting its phase so concurrent deletion
-- cannot invalidate the FK. Non-key updates from existing services can proceed.
INSERT INTO call_recording_phases (id, call_id, recording_key, started_at, media_started_at, ended_at)
SELECT COALESCE(cr.egress_id, 'legacy:' || cr.id::text), cr.id, cr.recording_key,
       COALESCE(cr.recording_started_at, cr.started_at), cr.recording_started_at, cr.ended_at
FROM call_records cr
JOIN call_entities ce ON ce.id = cr.id
WHERE cr.egress_id IS NOT NULL OR cr.recording_key IS NOT NULL
FOR KEY SHARE OF ce
ON CONFLICT (id) DO NOTHING;

INSERT INTO call_recording_phases (id, call_id, recording_key, started_at, media_started_at)
SELECT COALESCE(c.egress_id, 'legacy:' || c.id::text), c.id, c.recording_key,
       COALESCE(c.recording_started_at, c.created_at), c.recording_started_at
FROM calls c
JOIN call_entities ce ON ce.id = c.id
WHERE c.egress_id IS NOT NULL OR c.recording_key IS NOT NULL
FOR KEY SHARE OF ce
ON CONFLICT (id) DO NOTHING;
