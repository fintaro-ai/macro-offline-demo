-- Per-team task settings. task_skill_document_id names the skill document
-- AI agents follow when they create or change the team's tasks; NULL means
-- no task standard. "Document".id is TEXT, so the reference is TEXT too.
CREATE TABLE IF NOT EXISTS team_task_settings
(
    team_id                UUID        PRIMARY KEY NOT NULL REFERENCES team (id) ON DELETE CASCADE,
    task_skill_document_id TEXT        REFERENCES "Document" (id) ON DELETE SET NULL,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS team_task_settings_task_skill_document_id_idx
    ON team_task_settings (task_skill_document_id);
