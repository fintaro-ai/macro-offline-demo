-- no-transaction
-- Disconnecting an account reads the person's chats by owner and provider; the partial active_remote index cannot answer it, since it leaves out detached chats.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY external_chat_user_provider
ON external_chat (user_id, provider);
