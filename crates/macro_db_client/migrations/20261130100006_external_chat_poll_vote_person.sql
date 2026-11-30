-- no-transaction
-- Deleting a person cascades to their poll votes by person_id; the primary key leads with message_id.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY external_chat_poll_vote_person
ON external_chat_poll_vote (person_id);
