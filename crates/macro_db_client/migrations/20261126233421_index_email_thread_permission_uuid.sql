-- no-transaction
-- Run with a short session lock_timeout, e.g. PGOPTIONS='-c lock_timeout=5s'.
CREATE INDEX CONCURRENTLY idx_email_thread_permission_uuid
ON "EmailThreadPermission" (macro_try_parse_thread_uuid("threadId"))
WHERE macro_try_parse_thread_uuid("threadId") IS NOT NULL;
