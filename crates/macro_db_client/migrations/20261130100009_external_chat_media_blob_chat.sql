-- no-transaction
-- Deleting a chat cascades to its staged media by chat_id.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY external_chat_media_blob_chat
ON external_chat_media_blob (chat_id);
