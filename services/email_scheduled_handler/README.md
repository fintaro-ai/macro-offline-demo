# Email Scheduled Handler

This Lambda runs every minute and republishes eligible delivery/reconciliation
work from `email_scheduled_messages`. It also selects resolved or superseded
`email_deferred_message_deletions`, including rows with no remaining schedule.
Both use the existing scheduled message queue. The email domain worker reconciles
deferred deletion before claiming delivery; database claims prevent duplicate
submission. Failed queue writes remain eligible for the next scan.

## Self-hosted worker

`email_scheduled_local_worker` replaces the EventBridge trigger: a long-running
process that runs the same `ScheduledRecovery::scan()` every
`SCAN_INTERVAL_SECS` seconds (default 60). A failed round is logged and the
next tick retries. SIGTERM finishes the running round, then exits.

Env: `DATABASE_URL` (required), `LOCAL_AWS_URL` (SQS endpoint, e.g. ElasticMQ),
`OVERRIDE_EMAIL_SCHEDULED_QUEUE` (queue URL/name), `SCAN_INTERVAL_SECS`
(optional). The queue is consumed by the `pubsub_workers` binary of
`email_service`. Build the image with `SERVICE_NAME=email_scheduled_local_worker`
in `docker/Dockerfile`.
