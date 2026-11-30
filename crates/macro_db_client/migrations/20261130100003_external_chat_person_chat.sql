-- no-transaction
-- Deleting a chat cascades to its people by chat_id; UNIQUE (id, chat_id) does not lead with it.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY external_chat_person_chat
ON external_chat_person (chat_id);
