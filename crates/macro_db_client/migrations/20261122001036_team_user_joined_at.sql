-- Record when each member joined their team. Additive and compatible with older
-- binaries: writers that do not list the column get the default.
--
-- Rows that already exist have no recorded join time, so they all receive the
-- migration's timestamp. Treat joined_at as authoritative only for members
-- inserted after this migration.
SET LOCAL lock_timeout = '5s';

ALTER TABLE team_user
    ADD COLUMN joined_at timestamptz NOT NULL DEFAULT now();
