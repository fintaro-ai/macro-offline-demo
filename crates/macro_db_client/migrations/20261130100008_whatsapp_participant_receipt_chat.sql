-- no-transaction
-- Deleting a chat cascades to its receipts by chat_id; the primary key leads with account_id.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY whatsapp_participant_receipt_chat
ON whatsapp_participant_receipt (chat_id);
