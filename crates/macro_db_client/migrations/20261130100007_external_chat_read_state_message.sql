-- no-transaction
-- Deleting a message cascades to read states pointing at it by message_id; the primary key leads with user_id.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY external_chat_read_state_message
ON external_chat_read_state (message_id);
