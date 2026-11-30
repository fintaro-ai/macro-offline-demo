-- no-transaction
-- Deleting a message sets reply_to to NULL on the messages replying to it; without this each deleted message scanned the table.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY external_chat_message_reply_to
ON external_chat_message (reply_to)
WHERE reply_to IS NOT NULL;
