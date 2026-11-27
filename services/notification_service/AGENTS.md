# notification_service

## What it is

Serves Notifications across the product: a deployable service that composes
the `notification` domain crate into a running process. Exposes an HTTP API
for reading/unsubscribing from notifications, plus the Kafka-driven egress
worker that sends email, mobile push, browser push, and websocket notifications.

## Start here

- `src/main.rs`: composition root — wires `NotificationEgressService`,
  `NotificationWorker`, `NotificationEventsListener`, and the outbound adapters
  (`EmailAdapter`, `MobilePushAdapter`, `WebSocketGatewayAdapter`,
  `Kafka*RealtimePublisher`, `RedisRateLimitAdapter`) from `crates/notification`.
- `src/api.rs` + `src/api/context.rs`: HTTP routes — `user_notification.rs`
  (list/read, including the read-only `GET /user_notifications/recent` that
  skips invalid metadata), `unsubscribe.rs` (single and atomic bulk item mute/snooze, and a
  channel's `mentions_only` level on the single route),
  `notification_settings.rs` (a user's per-channel notification settings:
  list, update to its own full set of kinds or back to inheriting, and reset;
  `sections.rs` for Chat section settings),
  `health.rs`.
- Browser subscriptions use `UserOnly` HTTP routes under `/v1/web_push`.
  Ingress and egress both use `WEB_PUSH_ENABLED`, which defaults to off.
  Enable the channel after migrating the database and updating all consumers
  to understand Web Push queue messages. Provide `VAPID_PRIVATE_KEY` from the
  runtime secret store and use the configured app origin as VAPID contact.
- The ingress worker reads Chat section membership through
  `channel_labels::outbound::section_membership`, wired in `main.rs`.
- `src/model/notification.rs`: service-local request/response shapes.
- Push payload schemas come from `notification::domain::models::apple`; keep the
  frontend push validators generated from those same OpenAPI components.
- `README.md`: local DB setup.

## Scope

- Owns: process wiring (config, adapters, HTTP routes) for notifications; the
  domain logic (digesting, egress rules, send decisions) lives in
  `crates/notification` and `crates/notification_db_client`.
- Not here: notification domain logic itself → `crates/notification`.

## Recipes

- Add a notification HTTP route: `src/api/user_notification.rs` (or a new
  module) → `src/api.rs` → `src/api/swagger.rs`.
- Add a new egress channel: implement the port in `crates/notification`
  (`outbound/`) → wire the adapter in `src/main.rs`.

## Checks

- `cargo test -p notification_service` (`SQLX_OFFLINE` unset; needs local
  MacroDB — `just run_dbs -d`, then `just setup_macrodb`).

## Gotchas

- `DIGEST_EMAIL_ENABLED` defaults to `false`. Keep the digest worker running
  so it consumes and discards ready batches while delivery is disabled.

- PostgreSQL delete forwarding emits `notification.delete.publish` spans and
  logs publication failures. The retention Lambda is a separate binary/role;
  see `services/notification_retention_handler` and its rollout runbook.

- Don't log notification payloads on tracing spans (#7892) — they can carry
  sensitive content; log ids/types instead.
- `SES_CONFIGURATION_SET` is optional. When set, every notification email is
  sent through that SES configuration set and tagged `notification_type`, so
  its event destination reports delivery, bounce, open and click per type. Set
  it only once the configuration set exists in that account and region and
  the stack's SES policy (which allows `configuration-set/*`) is deployed.

## Related

- Skill: `new-service`

- The HTTP boundary validates optional signed agent correlation without changing existing authorization.
