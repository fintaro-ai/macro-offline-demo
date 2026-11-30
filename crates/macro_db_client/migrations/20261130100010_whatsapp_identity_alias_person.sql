-- no-transaction
-- Deleting a person cascades to their aliases through (person_id, chat_id); the primary key leads with chat_id, jid.
-- Single statement: CONCURRENTLY forbids the implicit transaction of a batch.
-- No IF NOT EXISTS, so an INVALID index left by an interrupted build fails the
-- next run instead of passing: drop it by hand and run again. Check with:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
CREATE INDEX CONCURRENTLY whatsapp_identity_alias_person
ON whatsapp_identity_alias (person_id, chat_id);
