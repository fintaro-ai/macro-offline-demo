-- The private feedback channel a customer team gets when it is created (see
-- teams::domain::feedback_channel). The column is the idempotency marker: it is
-- set once, atomically, by the first caller, so a retry never makes a second
-- channel. NULL means the team has none (feature off, or a team that predates it).
-- Deleting the channel clears the marker instead of blocking the delete.
-- `team` has one row per team and every new column value is NULL, so the table
-- lock and the foreign key check are instant; the lock on comms_channels is the
-- brief SHARE ROW EXCLUSIVE that adding a foreign key takes.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE team
    ADD COLUMN feedback_channel_id uuid REFERENCES comms_channels (id) ON DELETE SET NULL;

-- At most one team per channel; also lets the ON DELETE SET NULL action find its row.
CREATE UNIQUE INDEX team_feedback_channel_id_key
    ON team (feedback_channel_id)
    WHERE feedback_channel_id IS NOT NULL;
