SET LOCAL lock_timeout = '2s';

-- Acquire the schema locks without waiting on a writer that already holds a
-- lock in the opposite order during user or call deletion.
LOCK TABLE calls, call_records, call_entities IN SHARE ROW EXCLUSIVE MODE NOWAIT;

-- The call entity keeps its ID when the live session moves to call_records.
CREATE TABLE call_recording_phases (
    id TEXT PRIMARY KEY,
    call_id UUID NOT NULL REFERENCES call_entities(id) ON DELETE CASCADE,
    recording_key TEXT,
    started_at TIMESTAMPTZ NOT NULL,
    start_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    media_started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ
);

CREATE INDEX call_recording_phases_call_started_idx
    ON call_recording_phases (call_id, started_at, id);

CREATE INDEX call_recording_phases_recording_key_idx
    ON call_recording_phases (recording_key) WHERE recording_key IS NOT NULL;

-- Keep accepting writes from the previous service during a rolling deploy.
-- An update to the compatibility columns must never clear a phase's metadata.
CREATE FUNCTION sync_native_recording_phase() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    call_started_at TIMESTAMPTZ;
    call_ended_at TIMESTAMPTZ;
    phase_started_at TIMESTAMPTZ;
    phase_id TEXT;
BEGIN
    IF NEW.egress_id IS NULL AND NEW.recording_key IS NULL THEN
        RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'calls' THEN
        call_started_at := NEW.created_at;
    ELSE
        call_started_at := NEW.started_at;
        call_ended_at := CASE WHEN NEW.recording_key IS NOT NULL THEN NEW.ended_at END;
    END IF;

    phase_id := COALESCE(NEW.egress_id, 'legacy:' || NEW.id::text);
    phase_started_at := COALESCE(NEW.recording_started_at, call_started_at);
    IF TG_OP = 'UPDATE' AND NEW.egress_id IS DISTINCT FROM OLD.egress_id
       AND OLD.egress_id IS NOT NULL THEN
        phase_started_at := clock_timestamp();
    END IF;

    INSERT INTO call_recording_phases (id, call_id, recording_key, started_at, media_started_at, ended_at)
    VALUES (phase_id, NEW.id, NEW.recording_key, phase_started_at, NEW.recording_started_at, call_ended_at)
    ON CONFLICT (id) DO UPDATE
    SET recording_key = COALESCE(call_recording_phases.recording_key, EXCLUDED.recording_key),
        started_at = CASE
            WHEN call_recording_phases.start_confirmed THEN call_recording_phases.started_at
            ELSE COALESCE(EXCLUDED.media_started_at, call_recording_phases.started_at)
        END,
        media_started_at = COALESCE(EXCLUDED.media_started_at, call_recording_phases.media_started_at),
        ended_at = COALESCE(call_recording_phases.ended_at, EXCLUDED.ended_at)
    WHERE call_recording_phases.call_id = EXCLUDED.call_id;

    RETURN NEW;
END;
$$;

CREATE TRIGGER sync_native_recording_phase
    AFTER INSERT OR UPDATE OF egress_id, recording_key, recording_started_at ON calls
    FOR EACH ROW EXECUTE FUNCTION sync_native_recording_phase();
CREATE TRIGGER sync_native_recording_phase
    AFTER INSERT OR UPDATE OF egress_id, recording_key, recording_started_at ON call_records
    FOR EACH ROW EXECUTE FUNCTION sync_native_recording_phase();
